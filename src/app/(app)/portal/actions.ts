"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { LIMITE_REFERENCIA } from "@/lib/referencias";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/server";
import { nomeDeArquivoSeguro } from "@/lib/texto";

const schema = z.object({
  cliente_id: z.string().uuid("Escolha para qual empresa é o pedido."),
  titulo: z
    .string()
    .trim()
    .min(2, "Dê um título ao pedido.")
    .max(120, "O título passa de 120 letras."),
  briefing: z
    .string()
    .trim()
    .min(10, "Descreva o que você precisa.")
    .max(4000, "A descrição passa de 4.000 letras."),
  objetivo: z.string().trim().max(1000, "O objetivo passa de 1.000 letras."),
  prazo: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida."),
  links: z.string().max(4000),
  tipos: z
    .array(
      z.enum([
        "social",
        "design_digital",
        "design_impresso",
        "design_ambos",
        "video",
        "outros",
      ]),
    )
    .min(1, "Escolha o tipo de peça que você precisa."),
  tipo_outro: z
    .string()
    .trim()
    .max(200, "Descreva o outro formato em até 200 letras."),
});

/** O cliente pede um trabalho pelo portal; o pedido cai na triagem do atendimento. */
export async function solicitarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = schema.safeParse({
    cliente_id: form.get("cliente_id"),
    titulo: form.get("titulo"),
    briefing: form.get("briefing"),
    objetivo: form.get("objetivo") ?? "",
    prazo: form.get("prazo") ?? "",
    links: form.get("links") ?? "",
    tipos: form.getAll("tipos"),
    tipo_outro: String(form.get("tipo_outro") ?? ""),
  });
  if (
    r.success &&
    r.data.tipos.includes("outros") &&
    r.data.tipo_outro.length < 3
  )
    return { erro: "Descreva o outro formato que você precisa." };
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente")
    return { erro: "Só o cliente faz pedidos pelo portal." };

  const links = r.data.links
    .split(/[\s,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const invalidos = links.filter((l) => !/^https?:\/\/[^\s]+$/i.test(l));
  if (invalidos.length)
    return {
      erro: `Estes links não parecem válidos: ${invalidos.slice(0, 3).join(", ")}.`,
    };

  const supabase = await criarClienteServidor();
  const { data: pedidoId, error } = await supabase.rpc("solicitar_pedido", {
    p_cliente: r.data.cliente_id,
    p_titulo: r.data.titulo,
    p_briefing: r.data.briefing,
    p_objetivo: r.data.objetivo || null,
    p_prazo_desejado: r.data.prazo || null,
    p_links: links,
    p_tipos: r.data.tipos,
    p_tipo_outro: r.data.tipos.includes("outros") ? r.data.tipo_outro : null,
  });
  if (error) return { erro: traduzirErroBanco(error) };

  revalidatePath("/", "layout");
  dispararAvisos();
  return {
    ok: "Pedido enviado! O atendimento da agência vai analisar e responder em breve.",
    link: "/",
    id: pedidoId as string,
  };
}

const idPedido = z.string().uuid();

/** Passo 1 do anexo do cliente: confere que o pedido é dele e reserva o caminho do arquivo. */
export async function prepararAnexoPortal(
  pedido: string,
  nomeArquivo: string,
  tamanho: number,
): Promise<{ erro?: string; caminho?: string; token?: string }> {
  if (!idPedido.safeParse(pedido).success) return { erro: "Pedido inválido." };
  if (tamanho > LIMITE_REFERENCIA)
    return { erro: `${nomeArquivo}: maior que 50 MB.` };
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente")
    return { erro: "Só o cliente anexa arquivos pelo portal." };
  const supabase = await criarClienteServidor();
  const { data: p } = await supabase
    .from("pedidos")
    .select("id, cliente_id, estado, origem, criado_por, agencia_id")
    .eq("id", pedido)
    .maybeSingle();
  if (
    !p ||
    p.origem !== "portal" ||
    p.criado_por !== pessoa.id ||
    p.estado !== "triagem"
  )
    return { erro: "Não foi possível anexar arquivos a este pedido." };
  const servico = criarClienteServico();
  if (!servico)
    return { erro: "O envio de arquivos ainda não está disponível." };
  const caminho = `${p.agencia_id}/pedidos/${p.cliente_id}/${pedido}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await servico.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return { erro: `${nomeArquivo}: não foi possível enviar.` };
  return { caminho, token: data.token };
}

/** Passo 2: depois do envio ao Storage, registra o arquivo como referência do pedido. */
export async function registrarAnexoPortal(dados: {
  pedido: string;
  caminho: string;
  nome: string;
  tamanho: number;
  tipo_mime: string | null;
}): Promise<{ erro?: string }> {
  if (!idPedido.safeParse(dados.pedido).success)
    return { erro: "Pedido inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("anexar_arquivo_pedido_portal", {
    p_pedido: dados.pedido,
    p_caminho: dados.caminho,
    p_nome: dados.nome.slice(0, 200),
    p_tamanho: dados.tamanho,
    p_tipo_mime: dados.tipo_mime,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return {};
}

const schemaEdicao = schema
  .pick({ titulo: true, briefing: true, objetivo: true, prazo: true })
  .extend({
    pedido: z.string().uuid(),
  });

/** O cliente corrige o próprio pedido enquanto ele está em triagem. */
export async function editarPedidoDoCliente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = schemaEdicao.safeParse({
    pedido: form.get("pedido"),
    titulo: form.get("titulo"),
    briefing: form.get("briefing"),
    objetivo: form.get("objetivo") ?? "",
    prazo: form.get("prazo") ?? "",
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente")
    return { erro: "Só o cliente edita o pedido pelo portal." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("editar_pedido_portal", {
    p_pedido: r.data.pedido,
    p_titulo: r.data.titulo,
    p_briefing: r.data.briefing,
    p_objetivo: r.data.objetivo || null,
    p_prazo_sugerido: r.data.prazo || null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/", "layout");
  return { ok: "Pedido atualizado. O atendimento foi avisado." };
}

/** O cliente aprova o planejamento ou pede ajustes (o banco confere que ele pode aprovar). */
export async function decidirPlanejamento(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = z.string().uuid().safeParse(form.get("id"));
  const aprovar = form.get("decisao") === "aprovar";
  const comentario = String(form.get("comentario") ?? "").trim();
  if (!id.success) return { erro: "Planejamento inválido." };
  if (!aprovar && !comentario) return { erro: "Conte o que precisa mudar." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_planejamento", {
    p_plano: id.data,
    p_aprovar: aprovar,
    p_comentario: comentario || undefined,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/portal/planejamento");
  revalidatePath("/clientes", "layout");
  return {
    ok: aprovar ? "Planejamento aprovado." : "Ajustes enviados à equipe.",
  };
}
