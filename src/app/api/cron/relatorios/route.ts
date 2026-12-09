import { NextResponse, type NextRequest } from "next/server";
import { enviarRelatoriosDevidos } from "@/lib/relatorio/envio";

/** Chamado todo dia pela Vercel (vercel.json). Só aceita quem sabe o CRON_SECRET. */
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo)
    return new NextResponse("CRON_SECRET não configurado.", { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`)
    return new NextResponse("Não autorizado.", { status: 401 });
  return NextResponse.json(await enviarRelatoriosDevidos());
}
