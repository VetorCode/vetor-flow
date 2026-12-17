import { NextResponse, type NextRequest } from "next/server";
import { enviarAvisosPendentes } from "@/lib/avisos-email";

/**
 * Chamado todo dia às 18h15 (Brasília) pela Vercel, logo depois de o banco prorrogar as aprovações vencidas:
 * envia por e-mail os avisos que o sistema criou sozinho. Só aceita quem sabe o CRON_SECRET.
 */
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo)
    return new NextResponse("CRON_SECRET não configurado.", { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`)
    return new NextResponse("Não autorizado.", { status: 401 });
  return NextResponse.json(await enviarAvisosPendentes());
}
