"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";

// Quem pode o quê é decidido pelo banco (RLS e funções). Aqui: validação e mensagens.

async function contexto() {
  const { ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  return { supabase: await criarClienteServidor(), agencia: ativo.agencia.id };
}

const uuid = z.string().uuid();
const opcional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s ? s : null;
};
const SEM_PERMISSAO = "Você não tem permissão para fazer isso.";

function pronto(pedido: string, ok: string): EstadoAcao {
  revalidatePath(`/pedidos/${pedido}`);
  revalidatePath("/pedidos");
  revalidatePath("/");
  revalidatePath("/clientes", "layout");
  revalidatePath("/contratos");
  return { ok };
}

// ---------------------------------------------------------------------------
// Pedido
// ---------------------------------------------------------------------------

const dadosPedido = z.object({
  titulo: z.string().trim().min(2, "Título: use pelo menos 2 letras.").max(120, "Título longo demais."),
  briefing: z.string().trim().max(10_000, "Briefing longo demais.").nullable(),
  objetivo: z.string().trim().max(2_000, "Objetivo longo demais.").nullable(),
  prioridade: z.enum(["baixa", "normal", "alta", "urgente"]),
  complexidade: z.enum(["P", "M", "G", "GG"]).nullable(),
  mes_referencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês de referência inválido.").nullable(),
  prazo_prometido: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Prazo prometido inválido.").nullable(),
});

function lerPedido(form: FormData) {
  return dadosPedido.safeParse({
    titulo: form.get("titulo"),
    briefing: opcional(form.get("briefing")),
    objetivo: opcional(form.get("objetivo")),
    prioridade: form.get("prioridade") || "normal",
    complexidade: opcional(form.get("complexidade")),
    mes_referencia: opcional(form.get("mes_referencia")),
    prazo_prometido: opcional(form.get("prazo_prometido")),
  });
}

export async function criarPedido(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  if (!cliente.success) return { erro: "Escolha o cliente." };
  const r = lerPedido(form);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("pedidos")
    .insert({ agencia_id: agencia, cliente_id: cliente.data, ...r.data })
    .select("id")
    .single();
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/pedidos");
  redirect(`/pedidos/${data.id}`);
}

export async function salvarPedido(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pedido inválido." };
  const r = lerPedido(form);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase } = await contexto();
  const { data, error } = await supabase.from("pedidos").update(r.data).eq("id", id.data).select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(id.data, "Pedido salvo.");
}

const linhaTriagem = z.object({
  formato_id: uuid,
  quantidade: z.number().int().min(1, "Quantidade: no mínimo 1.").max(50, "Quantidade: no máximo 50 por linha."),
  titulo: z.string().trim().max(120).optional(),
  plataforma: z.string().trim().max(60).optional(),
  data_publicacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de publicação inválida.").optional().or(z.literal("")),
});

export async function triarPedido(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const contrato = uuid.safeParse(form.get("contrato_id"));
  if (!pedido.success) return { erro: "Pedido inválido." };
  if (!contrato.success) return { erro: "Escolha o contrato." };
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(form.get("pecas") ?? "[]"));
  } catch {
    return { erro: "Linhas de peças inválidas." };
  }
  const linhas = z.array(linhaTriagem).min(1, "Adicione pelo menos uma peça.").max(100).safeParse(bruto);
  if (!linhas.success) return { erro: linhas.error.issues[0].message };
  const { supabase } = await contexto();
  const { data, error } = await supabase.rpc("triar_pedido", {
    p_pedido: pedido.data,
    p_contrato: contrato.data,
    p_pecas: linhas.data.map((l) => ({ ...l, data_publicacao: l.data_publicacao || null })),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, `${data} ${data === 1 ? "peça criada" : "peças criadas"}, com as tarefas e a franquia reservada.`);
}

export async function cancelarPedido(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pedido inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("cancelar_pedido", { p_pedido: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(id.data, "Pedido cancelado. A franquia reservada foi devolvida.");
}

// ---------------------------------------------------------------------------
// Peças e tarefas
// ---------------------------------------------------------------------------

export async function cancelarPeca(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Peça inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("cancelar_peca", { p_peca: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Peça cancelada. A franquia foi devolvida.");
}

export async function concluirTarefa(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Tarefa inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("concluir_tarefa", { p_tarefa: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Tarefa concluída.");
}

export async function atribuirTarefa(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const pessoaTexto = opcional(form.get("pessoa_id"));
  const pessoa = pessoaTexto ? uuid.safeParse(pessoaTexto) : null;
  if (!pedido.success || !id.success || (pessoa && !pessoa.success)) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("atribuir_tarefa", { p_tarefa: id.data, p_pessoa: pessoa?.data ?? null });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, pessoa ? "Responsável definido." : "Responsável removido.");
}
