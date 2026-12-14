"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { RECORRENCIAS, TIPOS_REUNIAO, instanteBrasilia } from "@/lib/reunioes";
import { criarClienteServidor } from "@/lib/supabase/server";

// Quem pode o quê é decidido no banco (RPCs agendar/cancelar/concluir). Aqui: validar e gravar.
const uuid = z.string().uuid();
const texto = (max: number) => z.string().trim().max(max).default("");

const reuniao = z.object({
  tipo: z.enum(TIPOS_REUNIAO),
  titulo: z.string().trim().min(2, "Dê um título à reunião.").max(160),
  dia: z.string(),
  hora: z.string(),
  duracao: z.coerce.number().int().min(5).max(720),
  link: texto(500),
  local: texto(200),
  pauta: texto(4000),
  recorrencia: z.enum(RECORRENCIAS),
  repeticoes: z.coerce.number().int().min(1).max(52).default(1),
});

export async function agendarReuniao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = reuniao.safeParse(Object.fromEntries(form));
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const inicio = instanteBrasilia(r.data.dia, r.data.hora);
  if (!inicio) return { erro: "Informe a data e a hora." };
  if (r.data.link && !/^https?:\/\//i.test(r.data.link))
    return { erro: "O link da chamada deve começar com https://" };
  const opc = (n: string) => {
    const v = String(form.get(n) ?? "");
    return v ? uuid.safeParse(v) : null;
  };
  const lead = opc("lead");
  const cliente = opc("cliente");
  if ((lead && !lead.success) || (cliente && !cliente.success))
    return { erro: "Escolha válida de lead ou cliente." };
  const participantes = form.getAll("participantes").map(String);
  if (!participantes.every((p) => uuid.safeParse(p).success))
    return { erro: "Participante inválido." };
  if (r.data.tipo === "comercial" && !lead?.data && !cliente?.data)
    return { erro: "Escolha o lead (ou o cliente) da reunião comercial." };
  if (r.data.tipo === "cliente" && !cliente?.data)
    return { erro: "Escolha o cliente da reunião." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("agendar_reuniao", {
    p_id: null,
    p_tipo: r.data.tipo,
    p_titulo: r.data.titulo,
    p_lead: r.data.tipo === "comercial" ? (lead?.data ?? null) : null,
    p_cliente: r.data.tipo === "interna" ? null : (cliente?.data ?? null),
    p_inicio: inicio,
    p_duracao: r.data.duracao,
    p_link: r.data.link,
    p_local: r.data.local,
    p_pauta: r.data.pauta,
    p_participantes: participantes,
    p_recorrencia: r.data.recorrencia,
    p_repeticoes: r.data.recorrencia === "nenhuma" ? 1 : r.data.repeticoes,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes");
  revalidatePath("/notificacoes");
  return { ok: "Reunião agendada. Os participantes foram avisados." };
}

export async function cancelarReuniao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_reuniao", {
    p_id: id.data,
    p_serie: form.get("serie") === "1",
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes");
  return { ok: "Reunião cancelada." };
}

export async function concluirReuniao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("concluir_reuniao", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes");
  return { ok: "Reunião marcada como realizada." };
}
