import { NextResponse, type NextRequest } from "next/server";
import { COMPETENCIA, rotuloDoMes, type Relatorio } from "@/lib/relatorio";
import { carregarIdentidade } from "@/lib/relatorio/identidade";
import { gerarPdf } from "@/lib/relatorio/pdf";
import { criarClienteServidor } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nomeDeArquivo(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/** Baixa o relatório em PDF. Quem pode ver o relatório é decidido pelo banco. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const cliente = p.get("cliente") ?? "";
  const mes = p.get("mes") ?? "";
  const formato = p.get("formato") === "horizontal" ? "horizontal" : "vertical";
  if (!UUID.test(cliente) || !COMPETENCIA.test(mes))
    return new NextResponse("Pedido inválido.", { status: 400 });

  const supabase = await criarClienteServidor();
  const { data: usuario } = await supabase.auth.getUser();
  if (!usuario.user)
    return new NextResponse("Entre para continuar.", { status: 401 });

  const { data, error } = await supabase.rpc("relatorio_do_cliente", {
    p_cliente: cliente,
    p_competencia: mes,
  });
  if (error || !data)
    return new NextResponse("Relatório indisponível.", { status: 404 });

  const r = data as Relatorio;
  const identidade = await carregarIdentidade(supabase, cliente);
  const pdf = await gerarPdf(r, formato, identidade);
  const arquivo = `relatorio-${nomeDeArquivo(r.cliente.nome)}-${mes}-${formato}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${arquivo}"; filename*=UTF-8''${encodeURIComponent(`Relatório ${rotuloDoMes(mes)} ${r.cliente.nome}.pdf`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
