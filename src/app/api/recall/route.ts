import { NextResponse, type NextRequest } from "next/server";
import {
  assinaturaValida,
  processarBot,
  servicoDeBanco,
} from "@/lib/ia-reuniao";
import { hojeIso } from "@/lib/pedidos";

export const maxDuration = 60;

/** Avisos do Recall.ai sobre o bot da reunião. Só aceita quem assina com o RECALL_WEBHOOK_SECRET. */
export async function POST(req: NextRequest) {
  const segredo = process.env.RECALL_WEBHOOK_SECRET;
  if (!segredo) return new NextResponse("Não configurado.", { status: 500 });
  const corpo = await req.text();
  if (!assinaturaValida(segredo, req.headers, corpo))
    return new NextResponse("Assinatura inválida.", { status: 401 });

  let evento: {
    event?: string;
    data?: { bot?: { id?: string }; data?: { sub_code?: string | null } };
  };
  try {
    evento = JSON.parse(corpo);
  } catch {
    return new NextResponse("Corpo inválido.", { status: 400 });
  }
  const bot = evento.data?.bot?.id;
  const banco = servicoDeBanco();
  if (!bot || !banco) return NextResponse.json({ ok: true });

  switch (evento.event) {
    case "bot.in_call_recording":
      await banco.rpc("ia_atualizar_situacao", {
        p_bot: bot,
        p_situacao: "gravando",
        p_erro: null,
      });
      break;
    case "bot.call_ended":
      await banco.rpc("ia_atualizar_situacao", {
        p_bot: bot,
        p_situacao: "processando",
        p_erro: null,
      });
      break;
    case "bot.fatal":
      await banco.rpc("ia_atualizar_situacao", {
        p_bot: bot,
        p_situacao: "erro",
        p_erro: `O bot não conseguiu gravar (${evento.data?.data?.sub_code ?? "erro"}).`,
      });
      break;
    case "bot.done": {
      const r = await processarBot(bot, hojeIso());
      // transcrição ainda não saiu: o Recall tenta de novo mais tarde
      if (r === "pendente")
        return new NextResponse("Transcrição ainda não pronta.", {
          status: 503,
        });
      break;
    }
  }
  return NextResponse.json({ ok: true });
}
