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

  const ncNome = String(form.get("nc_nome") ?? "").trim();
  if (ncNome && !(r.data.tipo === "comercial" && lead?.data))
    return { erro: "Para criar um contato, escolha o lead da reunião." };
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
  if (ncNome && lead?.data) {
    const { error: e2 } = await supabase.rpc("adicionar_pessoa_lead", {
      p_lead: lead.data,
      p_nome: ncNome,
      p_cargo: String(form.get("nc_cargo") ?? "").slice(0, 80),
      p_email: String(form.get("nc_email") ?? "").slice(0, 160),
      p_telefone: String(form.get("nc_telefone") ?? "").slice(0, 30),
    });
    if (e2)
      return {
        erro: `A reunião foi agendada, mas o contato não foi salvo: ${traduzirErroBanco(e2)}`,
      };
    revalidatePath(`/leads/${lead.data}`);
  }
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

export async function salvarAta(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  const ata = texto(20000).parse(form.get("ata"));
  const decisoes = texto(8000).parse(form.get("decisoes"));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_ata", {
    p_reuniao: id.data,
    p_ata: ata,
    p_decisoes: decisoes,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes", "layout");
  revalidatePath("/clientes", "layout");
  return { ok: "Ata salva." };
}

export async function sugerirPendencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const resp = uuid.safeParse(form.get("responsavel"));
  const descricao = z
    .string()
    .trim()
    .min(2, "Descreva a pendência.")
    .max(500)
    .safeParse(form.get("descricao"));
  if (!id.success) return { erro: "Reunião inválida." };
  if (!resp.success) return { erro: "Escolha o responsável." };
  if (!descricao.success)
    return { erro: descricao.error.issues[0]?.message ?? "Confira os dados." };
  const prazo = String(form.get("prazo") ?? "");
  if (prazo && !/^\d{4}-\d{2}-\d{2}$/.test(prazo))
    return { erro: "Prazo inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("sugerir_pendencia", {
    p_reuniao: id.data,
    p_descricao: descricao.data,
    p_responsavel: resp.data,
    p_prazo: prazo || null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath(`/reunioes/${id.data}`);
  return { ok: "Pendência sugerida. O responsável foi avisado." };
}

export async function removerPendencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pendência inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_pendencia", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes", "layout");
  return { ok: "Pendência removida." };
}

export async function decidirPendencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const decisao = z.enum(["aceita", "recusada"]).safeParse(form.get("decisao"));
  if (!id.success || !decisao.success) return { erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_pendencia", {
    p_id: id.data,
    p_decisao: decisao.data,
    p_motivo: String(form.get("motivo") ?? "").slice(0, 300),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes", "layout");
  return {
    ok: decisao.data === "aceita" ? "Pendência aceita." : "Pendência recusada.",
  };
}

export async function concluirPendencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pendência inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("concluir_pendencia", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/reunioes", "layout");
  return { ok: "Pendência concluída." };
}
