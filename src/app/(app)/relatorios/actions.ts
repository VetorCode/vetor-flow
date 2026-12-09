"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { COMPETENCIA } from "@/lib/relatorio";

// Quem pode o quê é decidido pelo banco (RLS e funções). Aqui: validação, gravação e mensagens.

async function contexto() {
  const { ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  return { supabase: await criarClienteServidor(), agencia: ativo.agencia.id };
}

const uuid = z.string().uuid();

/** "Fechar o mês": guarda a foto do relatório, que passa a ser a que o cliente vê. */
export async function fecharRelatorio(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const mes = String(form.get("mes") ?? "");
  if (!cliente.success || !COMPETENCIA.test(mes))
    return { erro: "Escolha o cliente e o mês." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("gerar_relatorio", {
    p_cliente: cliente.data,
    p_competencia: mes,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/relatorios");
  return { ok: "Relatório fechado. Esses números não mudam mais." };
}

const email = z.string().email();

export async function salvarAgendamento(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  const dia = Number(form.get("dia_do_mes"));
  if (!Number.isInteger(dia) || dia < 1 || dia > 28)
    return { erro: "Escolha um dia de 1 a 28." };
  const formato = String(form.get("pdf_formato") ?? "vertical");
  if (formato !== "vertical" && formato !== "horizontal")
    return { erro: "Escolha o formato do PDF." };

  const extras = [
    ...new Set(
      String(form.get("emails_extras") ?? "")
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (extras.length > 5) return { erro: "No máximo 5 e-mails extras." };
  const ruim = extras.find((e) => !email.safeParse(e).success);
  if (ruim) return { erro: `“${ruim}” não parece um e-mail válido.` };

  const valores = {
    ativo: form.get("ativo") === "on",
    dia_do_mes: dia,
    pdf_formato: formato,
    avisar_portal: form.get("avisar_portal") === "on",
    enviar_email: form.get("enviar_email") === "on",
    emails_extras: extras,
  };
  const { supabase, agencia } = await contexto();
  const { data: atual, error: erroLeitura } = await supabase
    .from("relatorios_agendados")
    .select("id")
    .eq("cliente_id", cliente.data)
    .is("excluido_em", null)
    .maybeSingle();
  if (erroLeitura) return { erro: traduzirErroBanco(erroLeitura) };

  const { data, error } = atual
    ? await supabase
        .from("relatorios_agendados")
        .update(valores)
        .eq("id", atual.id)
        .select("id")
    : await supabase
        .from("relatorios_agendados")
        .insert({ agencia_id: agencia, cliente_id: cliente.data, ...valores })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  revalidatePath("/relatorios");
  return {
    ok: valores.ativo
      ? "Envio automático salvo."
      : "Envio automático desligado para este cliente.",
  };
}
