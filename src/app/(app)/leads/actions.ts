"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerDinheiro } from "@/lib/contratos";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { ETAPAS_LEAD, ORIGENS_LEAD, TIPOS_CONTATO } from "@/lib/leads";
import { criarClienteServidor } from "@/lib/supabase/server";

// Quem pode o quê é decidido no banco (propostas.editar). Aqui: validar e gravar.

const uuid = z.string().uuid();
const texto = (max: number) => z.string().trim().max(max).default("");
const data = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

function atualizar(id?: string) {
  revalidatePath("/leads");
  if (id) revalidatePath(`/leads/${id}`);
}

const lead = z.object({
  empresa: z
    .string()
    .trim()
    .min(2, "Informe o nome da empresa.")
    .max(120, "Nome da empresa longo demais."),
  contato_nome: texto(120),
  contato_email: texto(160),
  contato_telefone: texto(30),
  origem: z.enum(ORIGENS_LEAD),
  proxima_acao: texto(200),
  observacoes: texto(2000),
  indicado_por_nome: texto(120),
  indicado_por_telefone: texto(30),
  indicacao_comissao: texto(500),
});

export async function salvarLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const r = lead.safeParse(Object.fromEntries(form));
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  if (id && !id.success) return { erro: "Lead inválido." };
  const valorTexto = String(form.get("valor") ?? "");
  const valor = valorTexto === "" ? null : lerDinheiro(valorTexto);
  if (Number.isNaN(valor))
    return { erro: "Valor estimado: use algo como 25000 ou 25.000,00." };
  const quando = form.get("proxima_acao_em")
    ? data.safeParse(String(form.get("proxima_acao_em")))
    : null;
  if (quando && !quando.success)
    return { erro: "Data da próxima ação inválida." };
  const resp = form.get("responsavel")
    ? uuid.safeParse(form.get("responsavel"))
    : null;
  if (resp && !resp.success) return { erro: "Responsável inválido." };

  const supabase = await criarClienteServidor();
  const { data: novo, error } = await supabase.rpc("salvar_lead", {
    p_id: id?.data ?? null,
    p_empresa: r.data.empresa,
    p_contato_nome: r.data.contato_nome,
    p_contato_email: r.data.contato_email,
    p_contato_telefone: r.data.contato_telefone,
    p_origem: r.data.origem,
    p_responsavel: resp?.data ?? null,
    p_valor: valor,
    p_proxima_acao: r.data.proxima_acao,
    p_proxima_acao_em: quando?.data ?? null,
    p_observacoes: r.data.observacoes,
    p_indicado_nome: r.data.indicado_por_nome,
    p_indicado_telefone: r.data.indicado_por_telefone,
    p_indicacao_comissao: r.data.indicacao_comissao,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(novo as string);
  if (!id) redirect(`/leads/${novo as string}`);
  return { ok: "Lead salvo." };
}

export async function mudarEtapaLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const etapa = z.enum(ETAPAS_LEAD).safeParse(form.get("etapa"));
  if (!id.success || !etapa.success) return { erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("mudar_etapa_lead", {
    p_id: id.data,
    p_etapa: etapa.data,
    p_motivo: String(form.get("motivo") ?? "").slice(0, 300),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(id.data);
  revalidatePath("/clientes", "layout");
  return { ok: "Etapa atualizada." };
}

export async function registrarContatoLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const tipo = z.enum(TIPOS_CONTATO).safeParse(form.get("tipo"));
  const resumo = z
    .string()
    .trim()
    .min(2, "Conte rapidamente como foi o contato.")
    .max(1000)
    .safeParse(form.get("resumo"));
  if (!id.success || !tipo.success) return { erro: "Dados inválidos." };
  if (!resumo.success)
    return { erro: resumo.error.issues[0]?.message ?? "Confira o resumo." };
  const quando = form.get("proxima_acao_em")
    ? data.safeParse(String(form.get("proxima_acao_em")))
    : null;
  if (quando && !quando.success)
    return { erro: "Data da próxima ação inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_contato_lead", {
    p_lead: id.data,
    p_tipo: tipo.data,
    p_resumo: resumo.data,
    p_proxima_acao: String(form.get("proxima_acao") ?? "").slice(0, 200),
    p_proxima_acao_em: quando?.data ?? null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(id.data);
  return { ok: "Contato registrado." };
}

export async function adicionarPessoaLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const nome = z
    .string()
    .trim()
    .min(2, "Informe o nome do contato.")
    .max(120)
    .safeParse(form.get("nome"));
  if (!id.success) return { erro: "Lead inválido." };
  if (!nome.success)
    return { erro: nome.error.issues[0]?.message ?? "Confira o nome." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("adicionar_pessoa_lead", {
    p_lead: id.data,
    p_nome: nome.data,
    p_cargo: String(form.get("cargo") ?? "").slice(0, 80),
    p_email: String(form.get("email") ?? "").slice(0, 160),
    p_telefone: String(form.get("telefone") ?? "").slice(0, 30),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(id.data);
  return { ok: "Contato adicionado." };
}

export async function removerPessoaLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const lead = uuid.safeParse(form.get("lead"));
  if (!id.success || !lead.success) return { erro: "Contato inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_pessoa_lead", {
    p_id: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(lead.data);
  return { ok: "Contato removido." };
}

export async function excluirLead(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Lead inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("excluir_lead", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  redirect("/leads");
}
