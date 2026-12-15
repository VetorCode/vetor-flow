import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * IA na reunião: um bot do Recall.ai entra na chamada pelo link e grava a transcrição; ao fim, a
 * Anthropic (Claude) transforma a transcrição em ata, decisões e pendências sugeridas.
 * Chaves só em variáveis de ambiente (Vercel): RECALL_API_KEY, RECALL_REGION, RECALL_WEBHOOK_SECRET,
 * ANTHROPIC_API_KEY (e, opcional, ANTHROPIC_MODELO) e SUPABASE_SERVICE_ROLE_KEY.
 */

export function servicoDeBanco() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const iaConfigurada = () =>
  !!process.env.RECALL_API_KEY &&
  !!process.env.ANTHROPIC_API_KEY &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
  !!process.env.RECALL_WEBHOOK_SECRET;

const base = () =>
  `https://${process.env.RECALL_REGION || "us-east-1"}.recall.ai/api/v1`;
const cabecalho = () => ({
  Authorization: `Token ${process.env.RECALL_API_KEY}`,
  "Content-Type": "application/json",
});

/** Manda o bot para a chamada. Devolve o id do bot ou a mensagem de erro. */
export async function criarBot(
  link: string,
  entrarEm: Date | null,
): Promise<{ id: string } | { erro: string }> {
  const corpo = (idioma: boolean) => ({
    meeting_url: link,
    bot_name: "Vetor Flow (anotações da reunião)",
    ...(entrarEm ? { join_at: entrarEm.toISOString() } : {}),
    recording_config: {
      transcript: {
        provider: {
          recallai_streaming: idioma ? { language_code: "pt" } : {},
        },
      },
    },
  });
  try {
    let r = await fetch(`${base()}/bot/`, {
      method: "POST",
      headers: cabecalho(),
      body: JSON.stringify(corpo(true)),
    });
    // se o idioma for recusado, tenta de novo com a detecção padrão
    if (r.status === 400)
      r = await fetch(`${base()}/bot/`, {
        method: "POST",
        headers: cabecalho(),
        body: JSON.stringify(corpo(false)),
      });
    if (!r.ok)
      return {
        erro: `O Recall recusou o pedido (${r.status}). Confira o link da chamada.`,
      };
    const j = (await r.json()) as { id?: string };
    return j.id ? { id: j.id } : { erro: "Resposta inesperada do Recall." };
  } catch {
    return { erro: "Não consegui falar com o Recall agora." };
  }
}

/** Tira o bot de uma reunião cancelada (melhor esforço). */
export async function apagarBot(id: string) {
  try {
    await fetch(`${base()}/bot/${encodeURIComponent(id)}/`, {
      method: "DELETE",
      headers: cabecalho(),
    });
  } catch {
    /* sem problema: o bot só entraria numa reunião cancelada */
  }
}

type Trecho = {
  participant?: { name?: string | null };
  words?: { text?: string }[];
};

/** Texto da conversa ("Nome: fala"), "pendente" se ainda não saiu, ou null se está vazia. */
export async function buscarTranscricao(
  botId: string,
): Promise<string | null | "pendente"> {
  const r = await fetch(`${base()}/bot/${encodeURIComponent(botId)}/`, {
    headers: cabecalho(),
  });
  if (!r.ok) throw new Error(`Recall respondeu ${r.status} ao buscar o bot.`);
  const bot = (await r.json()) as {
    recordings?: {
      media_shortcuts?: { transcript?: { data?: { download_url?: string } } };
    }[];
  };
  const url =
    bot.recordings?.[0]?.media_shortcuts?.transcript?.data?.download_url;
  if (!url) return "pendente";
  const t = await fetch(url);
  if (!t.ok)
    throw new Error(`Não consegui baixar a transcrição (${t.status}).`);
  const trechos = (await t.json()) as Trecho[];
  const linhas: string[] = [];
  let ultimo = "";
  for (const x of trechos) {
    const nome = x.participant?.name?.trim() || "Participante";
    const fala = (x.words ?? [])
      .map((w) => w.text ?? "")
      .join(" ")
      .trim();
    if (!fala) continue;
    if (nome === ultimo && linhas.length)
      linhas[linhas.length - 1] += ` ${fala}`;
    else linhas.push(`${nome}: ${fala}`);
    ultimo = nome;
  }
  return linhas.length ? linhas.join("\n") : null;
}

const resposta = z.object({
  decisoes: z.array(z.string()).default([]),
  ata: z.string().default(""),
  pendencias: z
    .array(
      z.object({
        descricao: z.string(),
        responsavel: z.string().nullable().default(null),
        prazo: z.string().nullable().default(null),
      }),
    )
    .default([]),
});
export type AtaIA = z.infer<typeof resposta>;

export type ContextoReuniao = {
  reuniao_id: string;
  titulo: string;
  pauta: string | null;
  tipo: string;
  cliente: string | null;
  lead: string | null;
  participantes: { membro_id: string; nome: string }[];
};

export async function gerarAta(
  transcricao: string,
  ctx: ContextoReuniao,
  hoje: string,
): Promise<AtaIA> {
  const nomes = ctx.participantes.map((p) => p.nome);
  const sistema = `Você escreve atas de reunião de uma agência de marketing brasileira, em português do Brasil.
Use só o que foi dito na transcrição. Não invente decisões, números, prazos nem responsáveis.
Escreva direto, sem adjetivos vazios e sem travessão como recurso de estilo.
Responda APENAS com um objeto JSON, sem texto fora dele, neste formato:
{"decisoes": ["..."], "ata": "...", "pendencias": [{"descricao": "...", "responsavel": "nome exato da lista ou null", "prazo": "AAAA-MM-DD ou null"}]}
- "decisoes": o que ficou combinado ou decidido, uma frase curta por item.
- "ata": resumo em parágrafos curtos do que foi tratado, com quem disse o quê quando for relevante.
- "pendencias": ações a fazer. "responsavel" só pode ser um dos nomes da lista de participantes da equipe; se a pessoa não estiver na lista ou não ficou claro, use null. "prazo" só se foi dito (ou "amanhã", "sexta" etc., calculados a partir de hoje); senão null.
Hoje é ${hoje}.`;
  const usuario = `Reunião: ${ctx.titulo}
${ctx.cliente ? `Cliente: ${ctx.cliente}\n` : ""}${ctx.lead ? `Lead: ${ctx.lead}\n` : ""}${ctx.pauta ? `Pauta combinada: ${ctx.pauta}\n` : ""}Participantes da equipe (use estes nomes em "responsavel"): ${nomes.join(", ") || "nenhum informado"}

Transcrição:
${transcricao.slice(0, 200_000)}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODELO || "claude-haiku-5-5",
      max_tokens: 4000,
      system: sistema,
      messages: [{ role: "user", content: usuario }],
    }),
  });
  if (!r.ok) throw new Error(`A IA respondeu ${r.status}.`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const texto = (j.content ?? []).map((c) => c.text ?? "").join("");
  const ini = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (ini < 0 || fim < ini)
    throw new Error("A IA não devolveu a ata no formato esperado.");
  return resposta.parse(JSON.parse(texto.slice(ini, fim + 1)));
}

function achar(nome: string | null, ctx: ContextoReuniao) {
  if (!nome) return null;
  const n = nome.trim().toLowerCase();
  const exato = ctx.participantes.find(
    (p) => p.nome.trim().toLowerCase() === n,
  );
  if (exato) return exato.membro_id;
  const parecidos = ctx.participantes.filter((p) => {
    const pn = p.nome.trim().toLowerCase();
    return (
      pn.startsWith(n) ||
      n.startsWith(pn) ||
      pn.split(" ")[0] === n.split(" ")[0]
    );
  });
  return parecidos.length === 1 ? parecidos[0].membro_id : null;
}

/** Busca a transcrição, gera a ata e grava. Devolve "ok", "pendente" (tente de novo) ou "erro". */
export async function processarBot(
  botId: string,
  hoje: string,
): Promise<"ok" | "pendente" | "erro"> {
  const banco = servicoDeBanco();
  if (!banco || !process.env.ANTHROPIC_API_KEY || !process.env.RECALL_API_KEY)
    return "erro";
  const falhar = async (msg: string) => {
    await banco.rpc("ia_atualizar_situacao", {
      p_bot: botId,
      p_situacao: "erro",
      p_erro: msg,
    });
    return "erro" as const;
  };
  try {
    const { data: ctx } = await banco.rpc("ia_contexto_reuniao", {
      p_bot: botId,
    });
    if (!ctx) return "erro";
    await banco.rpc("ia_atualizar_situacao", {
      p_bot: botId,
      p_situacao: "processando",
      p_erro: null,
    });
    const transcricao = await buscarTranscricao(botId);
    if (transcricao === "pendente") return "pendente";
    if (!transcricao)
      return await falhar(
        "A transcrição veio vazia: ninguém falou ou o bot não foi admitido na chamada.",
      );
    const contexto = ctx as ContextoReuniao;
    const ata = await gerarAta(transcricao, contexto, hoje);
    // pendência sem responsável da equipe não vira tarefa: vai para o texto da ata
    const validas: {
      descricao: string;
      responsavel: string;
      prazo: string | null;
    }[] = [];
    const soltas: string[] = [];
    for (const p of ata.pendencias) {
      const resp = achar(p.responsavel, contexto);
      if (resp)
        validas.push({
          descricao: p.descricao,
          responsavel: resp,
          prazo:
            p.prazo && /^\d{4}-\d{2}-\d{2}$/.test(p.prazo) ? p.prazo : null,
        });
      else soltas.push(p.descricao);
    }
    const textoAta =
      ata.ata +
      (soltas.length
        ? `\n\nPendências sem responsável definido:\n${soltas.map((s) => `- ${s}`).join("\n")}`
        : "") +
      "\n\n(Ata gerada pela IA a partir da transcrição. Confira antes de usar.)";
    const { error } = await banco.rpc("ia_gravar_ata", {
      p_bot: botId,
      p_ata: textoAta,
      p_decisoes: ata.decisoes.map((d) => `- ${d}`).join("\n"),
      p_pendencias: validas,
    });
    if (error) return await falhar("Não consegui gravar a ata.");
    return "ok";
  } catch (e) {
    return await falhar(
      e instanceof Error ? e.message.slice(0, 300) : "Falha ao gerar a ata.",
    );
  }
}

/** Confere a assinatura do aviso do Recall (HMAC-SHA256, padrão Svix/Standard Webhooks). */
export function assinaturaValida(
  segredo: string,
  cab: Headers,
  corpo: string,
): boolean {
  const id = cab.get("webhook-id") ?? cab.get("svix-id");
  const ts = cab.get("webhook-timestamp") ?? cab.get("svix-timestamp");
  const sig = cab.get("webhook-signature") ?? cab.get("svix-signature");
  if (!id || !ts || !sig) return false;
  const idade = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(idade) || idade > 300) return false;
  const chave = Buffer.from(segredo.replace(/^whsec_/, ""), "base64");
  const esperado = createHmac("sha256", chave)
    .update(`${id}.${ts}.${corpo}`)
    .digest();
  return sig.split(" ").some((parte) => {
    const [versao, valor] = parte.split(",");
    if (versao !== "v1" || !valor) return false;
    const recebido = Buffer.from(valor, "base64");
    return (
      recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
    );
  });
}
