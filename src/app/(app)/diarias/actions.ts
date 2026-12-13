"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { lerDinheiro } from "@/lib/contratos";
import { ROTULO_CATEGORIA_DESPESA } from "@/lib/diarias";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

function atualizar() {
  revalidatePath("/diarias");
  revalidatePath("/diarias/despesas");
  revalidatePath("/portal/diarias");
}

const pedido = z.object({
  cliente_id: z.string().uuid("Escolha a empresa."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data da diária."),
  periodo: z.enum(["dia_inteiro", "manha", "tarde"]),
  local: z
    .string()
    .trim()
    .min(3, "Informe o local da filmagem.")
    .max(200, "O local passa de 200 letras."),
  descricao: z
    .string()
    .trim()
    .min(5, "Descreva o que será filmado.")
    .max(1000, "A descrição passa de 1.000 letras."),
  cobertura: z.enum(["direto", "adicional"]),
});

/** Cliente ou atendimento pede uma diária da equipe de filmagem. O banco decide se sai pelo contrato. */
export async function pedirDiaria(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = pedido.safeParse({
    cliente_id: form.get("cliente_id"),
    data: form.get("data"),
    periodo: form.get("periodo") || "dia_inteiro",
    local: form.get("local"),
    descricao: form.get("descricao"),
    cobertura: form.get("cobertura") || "adicional",
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { ativo } = await obterSessao();
  if (!ativo) return { erro: "Sem agência ativa." };
  const supabase = await criarClienteServidor();
  const { data: id, error } = await supabase.rpc("solicitar_diaria", {
    p_cliente: r.data.cliente_id,
    p_data: r.data.data,
    p_periodo: r.data.periodo,
    p_local: r.data.local,
    p_descricao: r.data.descricao,
    p_cobertura_sem_saldo: r.data.cobertura,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  const { data: d } = await supabase
    .from("diarias")
    .select("cobertura")
    .eq("id", id)
    .maybeSingle();
  atualizar();
  dispararAvisos();
  return {
    ok:
      d?.cobertura === "contrato"
        ? "Diária pedida. Ela usa uma diária do seu contrato; a agência vai confirmar."
        : "Diária pedida. Seu contrato não tem diária disponível nesta data, então a agência confirma o valor com você.",
  };
}

export async function cancelarDiaria(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return { erro: "Diária inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_diaria", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  return { ok: "Diária cancelada." };
}

const decisao = z.object({
  id: z.string().uuid(),
  novo: z.enum(["confirmada", "recusada", "realizada", "cancelada"]),
  nota: z.string().trim().max(1000, "A anotação passa de 1.000 letras."),
});

/** A agência confirma (com valor, se não for pelo contrato), recusa, marca como realizada ou cancela. */
export async function decidirDiaria(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = decisao.safeParse({
    id: form.get("id"),
    novo: form.get("novo"),
    nota: form.get("nota") ?? "",
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const valor = lerDinheiro(form.get("valor"));
  if (Number.isNaN(valor))
    return { erro: "Valor: use só números (ex.: 3500,00)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_diaria", {
    p_id: r.data.id,
    p_novo: r.data.novo,
    p_valor: valor,
    p_nota: r.data.nota || null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  dispararAvisos();
  return { ok: "Diária atualizada." };
}

const despesa = z.object({
  diaria: z.string().uuid(),
  categoria: z.enum(
    Object.keys(ROTULO_CATEGORIA_DESPESA) as [string, ...string[]],
  ),
  descricao: z
    .string()
    .trim()
    .min(2, "Descreva a despesa.")
    .max(200, "A descrição passa de 200 letras."),
});

export async function lancarDespesa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = despesa.safeParse({
    diaria: form.get("diaria"),
    categoria: form.get("categoria"),
    descricao: form.get("descricao"),
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const valor = lerDinheiro(form.get("valor"));
  if (valor === null || Number.isNaN(valor))
    return { erro: "Informe o valor (ex.: 180,50)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_despesa_diaria", {
    p_diaria: r.data.diaria,
    p_categoria: r.data.categoria,
    p_descricao: r.data.descricao,
    p_valor: valor,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  return { ok: "Despesa registrada." };
}

export async function removerDespesa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return { erro: "Despesa inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_despesa_diaria", {
    p_id: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  return { ok: "Despesa removida." };
}
