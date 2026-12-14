"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { lerDinheiro } from "@/lib/contratos";
import { ROTULO_CATEGORIA_DESPESA } from "@/lib/diarias";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { nomeDeArquivoSeguro } from "@/lib/texto";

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

export type UploadDespesa = { erro?: string; caminho?: string; token?: string };

/** Passo 1 da foto: reserva o caminho na pasta da diária e devolve o token de envio direto ao Storage. */
export async function prepararUploadDespesa(
  diaria: string,
  nomeArquivo: string,
): Promise<UploadDespesa> {
  if (!z.string().uuid().safeParse(diaria).success)
    return { erro: "Diária inválida." };
  const { ativo } = await obterSessao();
  if (!ativo) return { erro: "Sessão expirada. Entre de novo." };
  const supabase = await criarClienteServidor();
  const { data: d } = await supabase
    .from("diarias")
    .select("cliente_id")
    .eq("id", diaria)
    .maybeSingle();
  if (!d) return { erro: "Diária não encontrada." };
  const caminho = `${ativo.agencia.id}/diarias/${d.cliente_id}/${diaria}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return { erro: "Você não tem permissão para enviar fotos desta diária." };
  return { caminho, token: data.token };
}

const caminhoOpcional = z.string().min(10).max(400).nullable();
const despesa = z.object({
  categoria: z.enum(
    Object.keys(ROTULO_CATEGORIA_DESPESA) as [string, ...string[]],
  ),
  descricao: z
    .string()
    .trim()
    .min(2, "Descreva a despesa.")
    .max(200, "A descrição passa de 200 letras."),
  valor: z.string().max(20),
  comprovante: caminhoOpcional,
  painel_antes: caminhoOpcional,
  painel_depois: caminhoOpcional,
  foto_adicional: caminhoOpcional,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});
const novaDespesa = despesa.extend({ diaria: z.string().uuid() });
const despesaEditada = despesa.extend({ id: z.string().uuid() });

function argumentosDaDespesa(d: z.infer<typeof despesa>, valor: number) {
  return {
    p_categoria: d.categoria,
    p_descricao: d.descricao,
    p_valor: valor,
    p_comprovante: d.comprovante,
    p_painel_antes: d.painel_antes,
    p_painel_depois: d.painel_depois,
    p_foto_adicional: d.foto_adicional,
    p_latitude: d.latitude,
    p_longitude: d.longitude,
  };
}

/** Passo 2: com as fotos já no Storage, grava a despesa (nova) com os caminhos. */
export async function lancarDespesa(
  dados: z.input<typeof novaDespesa>,
): Promise<EstadoAcao> {
  const r = novaDespesa.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const valor = lerDinheiro(r.data.valor);
  if (valor === null || Number.isNaN(valor))
    return { erro: "Informe o valor (ex.: 180,50)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_despesa_diaria", {
    p_diaria: r.data.diaria,
    ...argumentosDaDespesa(r.data, valor),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  return { ok: "Despesa registrada." };
}

/** Edita uma despesa já lançada (a tela reenvia as fotos que ficam). */
export async function editarDespesa(
  dados: z.input<typeof despesaEditada>,
): Promise<EstadoAcao> {
  const r = despesaEditada.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const valor = lerDinheiro(r.data.valor);
  if (valor === null || Number.isNaN(valor))
    return { erro: "Informe o valor (ex.: 180,50)." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("editar_despesa_diaria", {
    p_id: r.data.id,
    ...argumentosDaDespesa(r.data, valor),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  return { ok: "Despesa atualizada." };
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
