"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { lerDinheiro } from "@/lib/contratos";

// Quem pode o quê é decidido pelo RLS (contratos.editar, excedente.autorizar).
// Aqui: validação, gravação e mensagens.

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

function pronto(cliente: string, ok: string): EstadoAcao {
  revalidatePath(`/clientes/${cliente}`, "layout");
  revalidatePath("/contratos");
  return { ok };
}

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use uma data válida.");
const dinheiro = (rotulo: string) =>
  z
    .number()
    .min(0, `${rotulo}: use um valor positivo.`)
    .max(99_999_999, `${rotulo}: valor alto demais.`)
    .nullable();

// ---------------------------------------------------------------------------
// Contrato
// ---------------------------------------------------------------------------

const dadosContrato = z
  .object({
    titulo: z
      .string()
      .trim()
      .min(2, "Título: use pelo menos 2 letras.")
      .max(120, "Título longo demais."),
    status: z.enum(["rascunho", "ativo", "encerrado", "cancelado"]),
    tipo: z.enum(["recorrente", "projeto"]),
    vigencia_inicio: data,
    vigencia_fim: data.nullable(),
    modelo_cobranca: z.enum(["mensal", "por_entrega", "avulso"]),
    valor_mensal: dinheiro("Valor mensal"),
    valor_por_km: dinheiro("Valor por km"),
    emergencia_cobrada: z.boolean(),
    valor_emergencia: dinheiro("Valor da emergência"),
    sla: z.string().trim().max(500).nullable(),
    reajuste: z.string().trim().max(500).nullable(),
    franquia_acumulativa: z.boolean(),
  })
  .refine((d) => !d.vigencia_fim || d.vigencia_fim >= d.vigencia_inicio, {
    message: "O fim da vigência não pode ser antes do início.",
    path: ["vigencia_fim"],
  });

function lerContrato(form: FormData) {
  const mensal = lerDinheiro(form.get("valor_mensal"));
  const km = lerDinheiro(form.get("valor_por_km"));
  const emergencia = lerDinheiro(form.get("valor_emergencia"));
  const emergenciaCobrada = form.getAll("emergencia_cobrada").includes("on");
  if (Number.isNaN(emergencia))
    return {
      success: false as const,
      erro: "Valor da emergência: use só números (ex.: 500,00).",
    };
  if (emergenciaCobrada && emergencia === null)
    return {
      success: false as const,
      erro: "Informe o valor da emergência ou desmarque “Emergência cobrada”.",
    };
  if (Number.isNaN(mensal))
    return {
      success: false as const,
      erro: "Valor mensal: use só números (ex.: 3500,00).",
    };
  if (Number.isNaN(km))
    return {
      success: false as const,
      erro: "Valor por km: use só números (ex.: 1,80).",
    };
  const r = dadosContrato.safeParse({
    titulo: form.get("titulo"),
    status: form.get("status") || "rascunho",
    tipo: form.get("tipo") || "recorrente",
    vigencia_inicio: form.get("vigencia_inicio"),
    vigencia_fim: opcional(form.get("vigencia_fim")),
    modelo_cobranca: form.get("modelo_cobranca") || "mensal",
    valor_mensal: mensal,
    valor_por_km: km,
    emergencia_cobrada: emergenciaCobrada,
    valor_emergencia: emergenciaCobrada ? emergencia : null,
    sla: opcional(form.get("sla")),
    reajuste: opcional(form.get("reajuste")),
    franquia_acumulativa: form.getAll("franquia_acumulativa").includes("on"),
  });
  return r.success
    ? { success: true as const, dados: r.data }
    : { success: false as const, erro: r.error.issues[0].message };
}

export async function criarContrato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  const r = lerContrato(form);
  if (!r.success) return { erro: r.erro };
  const { supabase, agencia } = await contexto();
  const { error } = await supabase
    .from("contratos")
    .insert({ agencia_id: agencia, cliente_id: cliente.data, ...r.dados });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    cliente.data,
    "Contrato criado. Agora adicione os itens da franquia.",
  );
}

export async function salvarContrato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Contrato inválido." };
  const r = lerContrato(form);
  if (!r.success) return { erro: r.erro };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contratos")
    .update(r.dados)
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Contrato salvo.");
}

export async function removerContrato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Contrato inválido." };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contratos")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Contrato removido.");
}

// ---------------------------------------------------------------------------
// Itens da franquia
// ---------------------------------------------------------------------------

const dadosItem = z.object({
  quantidade: z.coerce
    .number()
    .int("Quantidade: use um número inteiro.")
    .min(1, "Quantidade: no mínimo 1.")
    .max(10_000, "Quantidade alta demais."),
  periodicidade: z.enum(["mensal", "vigencia", "avulso"]),
  alerta_percentual: z.coerce
    .number()
    .int()
    .min(1, "Alerta: entre 1 e 100%.")
    .max(100, "Alerta: entre 1 e 100%."),
  regra_excedente: z.enum(["pedir_autorizacao", "gerar_proposta", "bloquear"]),
  valor_unitario: dinheiro("Valor unitário"),
});

function lerItem(form: FormData) {
  const valor = lerDinheiro(form.get("valor_unitario"));
  if (Number.isNaN(valor))
    return {
      success: false as const,
      erro: "Valor unitário: use só números (ex.: 250,00).",
    };
  const r = dadosItem.safeParse({
    quantidade: form.get("quantidade"),
    periodicidade: form.get("periodicidade") || "mensal",
    alerta_percentual: form.get("alerta_percentual") || 80,
    regra_excedente: form.get("regra_excedente") || "pedir_autorizacao",
    valor_unitario: valor,
  });
  return r.success
    ? { success: true as const, dados: r.data }
    : { success: false as const, erro: r.error.issues[0].message };
}

export async function adicionarItem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const contrato = uuid.safeParse(form.get("contrato_id"));
  // "formato:<id>" ou "servico:<id>"
  const [tipo, ref] = String(form.get("alvo") ?? "").split(":");
  if (!cliente.success || !contrato.success)
    return { erro: "Contrato inválido." };
  if (
    (tipo !== "formato" && tipo !== "servico") ||
    !uuid.safeParse(ref).success
  ) {
    return { erro: "Escolha o formato ou o serviço do item." };
  }
  const r = lerItem(form);
  if (!r.success) return { erro: r.erro };
  const marcaBruta = String(form.get("marca_id") ?? "");
  const marca = marcaBruta ? uuid.safeParse(marcaBruta) : null;
  if (marca && !marca.success) return { erro: "Marca inválida." };
  const { supabase, agencia } = await contexto();
  const { error } = await supabase.from("contrato_itens").insert({
    agencia_id: agencia,
    contrato_id: contrato.data,
    marca_id: marca?.data ?? null,
    formato_id: tipo === "formato" ? ref : null,
    servico_id: tipo === "servico" ? ref : null,
    ...r.dados,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(cliente.data, "Item adicionado.");
}

export async function salvarItem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Item inválido." };
  const r = lerItem(form);
  if (!r.success) return { erro: r.erro };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contrato_itens")
    .update(r.dados)
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Item salvo.");
}

export async function removerItem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Item inválido." };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contrato_itens")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Item removido.");
}

// ---------------------------------------------------------------------------
// Excedente
// ---------------------------------------------------------------------------

export async function autorizarExcedente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const item = uuid.safeParse(form.get("item_id"));
  const competencia = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .safeParse(form.get("competencia"));
  const quantidade = z.coerce
    .number()
    .int()
    .min(1, "Quantidade: no mínimo 1.")
    .max(10_000)
    .safeParse(form.get("quantidade"));
  const valor = lerDinheiro(form.get("valor"));
  if (!cliente.success || !item.success || !competencia.success)
    return { erro: "Dados inválidos." };
  if (!quantidade.success) return { erro: quantidade.error.issues[0].message };
  if (Number.isNaN(valor))
    return { erro: "Valor: use só números (ex.: 450,00)." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("autorizar_excedente", {
    p_item: item.data,
    p_competencia: competencia.data,
    p_quantidade: quantidade.data,
    p_valor: valor,
    p_observacao: opcional(form.get("observacao")),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(cliente.data, "Excedente autorizado e registrado.");
}

// ---------------------------------------------------------------------------
// Contrato de projeto: entregáveis com prazo e "Cliente atrasou"
// ---------------------------------------------------------------------------

function somarDias(dataIso: string, dias: number) {
  const d = new Date(`${dataIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export async function adicionarEntregavel(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const contrato = uuid.safeParse(form.get("contrato_id"));
  const titulo = String(form.get("titulo") ?? "").trim();
  if (!cliente.success || !contrato.success)
    return { erro: "Contrato inválido." };
  if (titulo.length < 1) return { erro: "Dê um nome ao entregável." };
  if (titulo.length > 160) return { erro: "Nome longo demais." };
  const prazoBruto = opcional(form.get("prazo"));
  const diasBruto = opcional(form.get("dias_apos_inicio"));
  if (prazoBruto && !data.safeParse(prazoBruto).success)
    return { erro: "Prazo: use uma data válida." };
  const dias = diasBruto === null ? null : Number(diasBruto);
  if (dias !== null && (!Number.isInteger(dias) || dias < 0 || dias > 3650))
    return { erro: "Dias após o início: use um número de 0 a 3650." };
  const { supabase, agencia } = await contexto();
  let prazo = prazoBruto;
  if (!prazo && dias !== null) {
    // sugestão: o prazo sai do início da vigência mais os dias combinados
    const { data: c } = await supabase
      .from("contratos")
      .select("vigencia_inicio")
      .eq("id", contrato.data)
      .maybeSingle();
    if (!c) return { erro: SEM_PERMISSAO };
    prazo = somarDias(c.vigencia_inicio as string, dias);
  }
  const { error } = await supabase.from("contrato_entregaveis").insert({
    agencia_id: agencia,
    contrato_id: contrato.data,
    titulo,
    descricao: opcional(form.get("descricao")),
    dias_apos_inicio: dias,
    prazo,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(cliente.data, "Entregável adicionado.");
}

export async function marcarEntregavel(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  const entregue = form.get("entregue") === "sim";
  if (!cliente.success || !id.success) return { erro: "Entregável inválido." };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contrato_entregaveis")
    .update({
      estado: entregue ? "entregue" : "pendente",
      entregue_em: entregue ? new Date().toISOString() : null,
    })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(
    cliente.data,
    entregue ? "Marcado como entregue." : "Voltou para pendente.",
  );
}

export async function removerEntregavel(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Entregável inválido." };
  const { supabase } = await contexto();
  const { data: linhas, error } = await supabase
    .from("contrato_entregaveis")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!linhas?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Entregável removido.");
}

export async function clienteAtrasou(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const contrato = uuid.safeParse(form.get("contrato_id"));
  const dias = Number(form.get("dias"));
  if (!cliente.success || !contrato.success)
    return { erro: "Contrato inválido." };
  if (!Number.isInteger(dias) || dias < 1 || dias > 365)
    return { erro: "Informe de 1 a 365 dias de atraso." };
  const { supabase } = await contexto();
  const { data, error } = await supabase.rpc("cliente_atrasou", {
    p_contrato: contrato.data,
    p_dias: dias,
    p_motivo: String(form.get("motivo") ?? ""),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    cliente.data,
    `Atraso registrado: ${data} ${data === 1 ? "prazo foi empurrado" : "prazos foram empurrados"} em ${dias} ${dias === 1 ? "dia" : "dias"}, e o fim do contrato também.`,
  );
}
