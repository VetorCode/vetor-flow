"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { RECORRENCIAS, TIPOS_REUNIAO, instanteBrasilia } from "@/lib/reunioes";
import { hojeIso } from "@/lib/pedidos";
import {
  apagarBot,
  criarBot,
  iaConfigurada,
  processarBot,
} from "@/lib/ia-reuniao";
import { criarClienteServidor } from "@/lib/supabase/server";

const SEM_CONFIG =
  "A IA ainda não está configurada neste ambiente (faltam as chaves no Vercel).";

/** Manda o bot para cada reunião e guarda o resultado. Devolve a primeira mensagem de erro, se houver. */
async function ligarIaNasReunioes(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  ids: string[],
): Promise<string | null> {
  if (!iaConfigurada()) return SEM_CONFIG;
  const { data } = await supabase
    .from("reunioes")
    .select("id, inicio, link")
    .in("id", ids)
    .eq("status", "agendada");
  let primeiroErro: string | null = null;
  for (const r of data ?? []) {
    const inicio = new Date(r.inicio as string);
    // o Recall pede pelo menos 10 minutos de antecedência; depois disso o bot entra na hora
    const entrarEm =
      inicio.getTime() - Date.now() > 11 * 60_000 ? inicio : null;
    const bot = await criarBot(String(r.link), entrarEm);
    const { error } = await supabase.rpc("definir_ia_reuniao", {
      p_id: r.id,
      p_participa: true,
      p_bot: "id" in bot ? bot.id : null,
      p_erro: "erro" in bot ? bot.erro : null,
    });
    const msg =
      "erro" in bot ? bot.erro : error ? traduzirErroBanco(error) : null;
    if (msg && !primeiroErro) primeiroErro = msg;
  }
  return primeiroErro;
}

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
  const querIa = form.get("ia") === "on";
  if (querIa && !r.data.link)
    return { erro: "Para a IA participar, informe o link da chamada." };
  const { data: criada, error } = await supabase.rpc("agendar_reuniao", {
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
  let avisoIa = "";
  if (querIa && criada) {
    const { data: unica } = await supabase
      .from("reunioes")
      .select("id, serie_id")
      .eq("id", criada as string)
      .maybeSingle();
    const { data: todas } = unica?.serie_id
      ? await supabase
          .from("reunioes")
          .select("id")
          .eq("serie_id", unica.serie_id)
      : { data: [{ id: criada as string }] };
    const erroIa = await ligarIaNasReunioes(
      supabase,
      (todas ?? []).map((x) => x.id as string),
    );
    avisoIa = erroIa
      ? ` Mas a IA não foi ligada: ${erroIa}`
      : " A IA vai entrar na chamada e fazer a ata.";
  }
  revalidatePath("/reunioes", "layout");
  revalidatePath("/notificacoes");
  return {
    ok: `Reunião agendada. Os participantes foram avisados.${avisoIa}`,
  };
}

export async function cancelarReuniao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  const supabase = await criarClienteServidor();
  const serie = form.get("serie") === "1";
  const { data: alvo } = await supabase
    .from("reunioes")
    .select("serie_id, inicio")
    .eq("id", id.data)
    .maybeSingle();
  let consulta = supabase
    .from("reunioes")
    .select("ia_bot_id")
    .not("ia_bot_id", "is", null);
  consulta =
    serie && alvo?.serie_id
      ? consulta.eq("serie_id", alvo.serie_id).gte("inicio", alvo.inicio)
      : consulta.eq("id", id.data);
  const { data: bots } = await consulta;
  const { error } = await supabase.rpc("cancelar_reuniao", {
    p_id: id.data,
    p_serie: serie,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  for (const b of bots ?? []) await apagarBot(b.ia_bot_id as string);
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

export async function mudarIaReuniao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  const supabase = await criarClienteServidor();
  if (form.get("liga") === "1") {
    const erro = await ligarIaNasReunioes(supabase, [id.data]);
    if (erro) return { erro };
    revalidatePath(`/reunioes/${id.data}`);
    return { ok: "A IA vai entrar na chamada e fazer a ata." };
  }
  const { data: r } = await supabase
    .from("reunioes")
    .select("ia_bot_id")
    .eq("id", id.data)
    .maybeSingle();
  const { error } = await supabase.rpc("definir_ia_reuniao", {
    p_id: id.data,
    p_participa: false,
    p_bot: null,
    p_erro: null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  if (r?.ia_bot_id) await apagarBot(r.ia_bot_id as string);
  revalidatePath(`/reunioes/${id.data}`);
  return { ok: "A IA não vai participar desta reunião." };
}

/** Refaz a ata a partir da gravação (quando deu erro ou ficou presa em "processando"). */
export async function refazerAtaIa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Reunião inválida." };
  if (!iaConfigurada()) return { erro: SEM_CONFIG };
  const supabase = await criarClienteServidor();
  // regravar o que já está salvo serve só para conferir, no banco, que a pessoa pode mexer na reunião
  const { data: r } = await supabase
    .from("reunioes")
    .select("ia_bot_id, ia_situacao, ata, decisoes")
    .eq("id", id.data)
    .maybeSingle();
  if (!r?.ia_bot_id) return { erro: "Esta reunião não tem gravação da IA." };
  const { error: perm } = await supabase.rpc("salvar_ata", {
    p_reuniao: id.data,
    p_ata: r.ata ?? "",
    p_decisoes: r.decisoes ?? "",
  });
  if (perm) return { erro: traduzirErroBanco(perm) };
  const res = await processarBot(r.ia_bot_id as string, hojeIso());
  revalidatePath(`/reunioes/${id.data}`);
  return res === "ok"
    ? { ok: "Ata gerada." }
    : res === "pendente"
      ? {
          erro: "A gravação ainda está sendo processada. Tente de novo em alguns minutos.",
        }
      : { erro: "Não foi possível gerar a ata. Veja o motivo na reunião." };
}
