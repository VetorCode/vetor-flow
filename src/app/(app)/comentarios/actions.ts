"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/servico";
import { nomeDeArquivoSeguro } from "@/lib/texto";
import { LIMITE_REFERENCIA } from "@/lib/referencias";

// Comentários da peça: servem à equipe (tela do pedido) e ao cliente marcado (tela do portal).
// Quem pode o quê é decidido pelo banco; aqui ficam validação e mensagens.

const uuid = z.string().uuid();
const LIMITE_ANEXO = LIMITE_REFERENCIA;

export async function enviarComentario(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const peca = uuid.safeParse(form.get("peca_id"));
  const pedidoBruto = String(form.get("pedido_id") ?? "");
  const tarefaBruta = String(form.get("tarefa_id") ?? "").trim();
  const texto = String(form.get("texto") ?? "").trim();
  if (
    !peca.success ||
    (pedidoBruto && !uuid.safeParse(pedidoBruto).success) ||
    (tarefaBruta && !uuid.safeParse(tarefaBruta).success)
  )
    return { erro: "Comentário inválido." };
  if (!texto) return { erro: "Escreva o comentário." };
  if (texto.length > 4000)
    return { erro: "Comentário longo demais (máximo 4.000 letras)." };
  const mencoes = [
    ...new Set(
      form
        .getAll("mencoes")
        .map(String)
        .filter((m) => uuid.safeParse(m).success),
    ),
  ].slice(0, 20);
  const { ativo } = await obterSessao();
  if (!ativo) return { erro: "Entre para comentar." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("comentarios")
    .insert({
      agencia_id: ativo.agencia.id,
      peca_id: peca.data,
      tarefa_id: tarefaBruta || null,
      texto,
      mencoes,
    })
    .select("id")
    .single();
  if (error || !data) return { erro: traduzirErroBanco(error) };
  dispararAvisos();
  if (pedidoBruto) revalidatePath(`/pedidos/${pedidoBruto}`);
  revalidatePath(`/portal/conversas/${peca.data}`);
  revalidatePath("/notificacoes");
  return { ok: "Comentário enviado.", id: data.id as string };
}

/** Passo 1 do anexo: confere que o comentário é de quem pede e reserva o caminho do arquivo. */
export async function prepararAnexoComentario(
  comentario: string,
  nomeArquivo: string,
  tamanho: number,
): Promise<{ erro?: string; caminho?: string; token?: string }> {
  if (!uuid.safeParse(comentario).success)
    return { erro: "Comentário inválido." };
  if (tamanho > LIMITE_ANEXO)
    return { erro: `${nomeArquivo}: maior que 50 MB.` };
  const { pessoa } = await obterSessao();
  const supabase = await criarClienteServidor();
  const { data: c } = await supabase
    .from("comentarios")
    .select("id, agencia_id, cliente_id, criado_por")
    .eq("id", comentario)
    .maybeSingle();
  if (!c || c.criado_por !== pessoa.id)
    return { erro: "Não foi possível anexar arquivos a este comentário." };
  const servico = criarClienteServico();
  if (!servico)
    return { erro: "O envio de arquivos ainda não está disponível." };
  const caminho = `${c.agencia_id}/comentarios/${c.cliente_id}/${c.id}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await servico.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return { erro: `${nomeArquivo}: não foi possível enviar.` };
  return { caminho, token: data.token };
}

/** Passo 2: depois do envio ao Storage, registra o arquivo no comentário. */
export async function registrarAnexoComentario(dados: {
  comentario: string;
  pedido: string | null;
  peca: string;
  caminho: string;
  nome: string;
  tamanho: number;
  tipo_mime: string | null;
}): Promise<{ erro?: string }> {
  if (!uuid.safeParse(dados.comentario).success)
    return { erro: "Comentário inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("anexar_arquivo_comentario", {
    p_comentario: dados.comentario,
    p_caminho: dados.caminho,
    p_nome: dados.nome.slice(0, 200),
    p_tamanho: dados.tamanho,
    p_tipo_mime: dados.tipo_mime ?? undefined,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  if (dados.pedido && uuid.safeParse(dados.pedido).success)
    revalidatePath(`/pedidos/${dados.pedido}`);
  if (uuid.safeParse(dados.peca).success)
    revalidatePath(`/portal/conversas/${dados.peca}`);
  return {};
}
