"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { CHAVES_SLOT, extensaoDe, validarArquivoDoSlot } from "@/lib/kit-marca";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Quem pode enviar o quê é decidido pelo banco (RLS de marca_arquivos). Aqui: formato dos dados,
// caminho certo no Storage e troca da posição (o arquivo antigo fica com excluido_em).

async function contexto() {
  const { ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  return { supabase: await criarClienteServidor(), agencia: ativo.agencia.id };
}

const SEM_PERMISSAO = "Você não tem permissão para fazer isso.";
const cliente = z.string().uuid().nullable();
const slot = z.enum(CHAVES_SLOT);

function pastaDoKit(agencia: string, clienteId: string | null) {
  return clienteId
    ? `${agencia}/clientes/${clienteId}/`
    : `${agencia}/agencia/`;
}

function atualizar(clienteId: string | null) {
  revalidatePath(
    clienteId ? `/clientes/${clienteId}/marca` : "/configuracoes/identidade",
  );
}

/** Passo 1: reserva o caminho e devolve um token para enviar direto ao Storage. */
export async function reservarEnvioMarca(dados: {
  cliente_id: string | null;
  slot: string;
  nome: string;
  tamanho: number;
}): Promise<{ erro?: string; caminho?: string; token?: string }> {
  const c = cliente.safeParse(dados.cliente_id);
  const s = slot.safeParse(dados.slot);
  if (!c.success || !s.success) return { erro: "Dados inválidos." };
  const problema = validarArquivoDoSlot(s.data, dados.nome, dados.tamanho);
  if (problema) return { erro: problema };
  const { supabase, agencia } = await contexto();
  const caminho = `${pastaDoKit(agencia, c.data)}${randomUUID()}.${extensaoDe(dados.nome)}`;
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data) return { erro: SEM_PERMISSAO };
  return { caminho, token: data.token };
}

const registro = z.object({
  cliente_id: cliente,
  slot,
  nome: z.string().trim().min(1).max(200),
  caminho: z.string().min(10),
  tamanho: z.number().int().min(0),
  tipo_mime: z.string().max(120).nullable(),
});

/** Passo 2: confere o arquivo enviado e coloca na posição, no lugar do anterior. */
export async function registrarMarcaArquivo(
  dados: z.input<typeof registro>,
): Promise<EstadoAcao> {
  const r = registro.safeParse(dados);
  if (!r.success) return { erro: "Dados do arquivo inválidos." };
  const { cliente_id, slot: chave, nome, caminho, tamanho, tipo_mime } = r.data;
  const problema = validarArquivoDoSlot(chave, nome, tamanho);
  if (problema) return { erro: problema };
  const { supabase, agencia } = await contexto();
  if (
    !caminho.startsWith(pastaDoKit(agencia, cliente_id)) ||
    caminho.includes("..")
  )
    return { erro: "Caminho de arquivo inválido." };

  // PNG de verdade (e do tamanho dito): confere o começo do arquivo enviado
  if (extensaoDe(nome) === "png") {
    const { data: arq, error } = await supabase.storage
      .from("arquivos")
      .download(caminho);
    if (error || !arq)
      return { erro: "Não achei o arquivo enviado. Tente de novo." };
    const b = new Uint8Array(await arq.slice(0, 4).arrayBuffer());
    if (!(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47))
      return { erro: "Esse arquivo não é um PNG de verdade." };
  }

  const busca = supabase
    .from("marca_arquivos")
    .select("id")
    .eq("slot", chave)
    .is("excluido_em", null);
  const { data: antigos, error: eBusca } = await (cliente_id
    ? busca.eq("cliente_id", cliente_id)
    : busca.is("cliente_id", null));
  if (eBusca) return { erro: traduzirErroBanco(eBusca) };

  const agora = new Date().toISOString();
  const ids = (antigos ?? []).map((a) => a.id as string);
  if (ids.length) {
    const { data: tirados, error } = await supabase
      .from("marca_arquivos")
      .update({ excluido_em: agora })
      .in("id", ids)
      .select("id");
    if (error) return { erro: traduzirErroBanco(error) };
    if (!tirados?.length) return { erro: SEM_PERMISSAO };
  }
  const { error: eNovo } = await supabase.from("marca_arquivos").insert({
    agencia_id: agencia,
    cliente_id,
    slot: chave,
    nome,
    caminho,
    tamanho,
    tipo_mime,
  });
  if (eNovo) {
    // não perde o que já estava: devolve o anterior
    if (ids.length)
      await supabase
        .from("marca_arquivos")
        .update({ excluido_em: null })
        .in("id", ids);
    return { erro: traduzirErroBanco(eNovo) || SEM_PERMISSAO };
  }
  atualizar(cliente_id);
  return { ok: "Arquivo salvo." };
}

/** Manual da marca por link (em vez de arquivo). Link vazio remove o link atual. */
export async function salvarLinkManual(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const c = cliente.safeParse(form.get("cliente_id") || null);
  if (!c.success) return { erro: "Dados inválidos." };
  const link = String(form.get("link") ?? "").trim();
  if (!/^https?:\/\/\S+$/i.test(link) || link.length > 500)
    return { erro: "Cole um link completo, começando com https://" };
  const { supabase, agencia } = await contexto();

  const busca = supabase
    .from("marca_arquivos")
    .select("id")
    .eq("slot", "manual")
    .is("excluido_em", null);
  const { data: antigos } = await (c.data
    ? busca.eq("cliente_id", c.data)
    : busca.is("cliente_id", null));
  const ids = (antigos ?? []).map((a) => a.id as string);
  if (ids.length) {
    const { data, error } = await supabase
      .from("marca_arquivos")
      .update({ excluido_em: new Date().toISOString() })
      .in("id", ids)
      .select("id");
    if (error) return { erro: traduzirErroBanco(error) };
    if (!data?.length) return { erro: SEM_PERMISSAO };
  }
  const { error } = await supabase.from("marca_arquivos").insert({
    agencia_id: agencia,
    cliente_id: c.data,
    slot: "manual",
    nome: "Manual da marca (link)",
    link,
  });
  if (error) {
    if (ids.length)
      await supabase
        .from("marca_arquivos")
        .update({ excluido_em: null })
        .in("id", ids);
    return { erro: traduzirErroBanco(error) || SEM_PERMISSAO };
  }
  atualizar(c.data);
  return { ok: "Link salvo." };
}

export async function removerMarcaArquivo(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = z.string().uuid().safeParse(form.get("id"));
  const c = cliente.safeParse(form.get("cliente_id") || null);
  if (!id.success || !c.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("marca_arquivos")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  atualizar(c.data);
  return { ok: "Removido do kit." };
}
