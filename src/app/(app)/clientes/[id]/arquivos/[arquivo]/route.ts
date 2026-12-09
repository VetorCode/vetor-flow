import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Baixar arquivo: confere (pelo RLS) se a pessoa pode ver o registro e redireciona
 * para um link assinado do Storage que vale 60 segundos.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/clientes/[id]/arquivos/[arquivo]">,
) {
  const { arquivo } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(arquivo))
    return new NextResponse("Arquivo não encontrado", { status: 404 });

  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("arquivos_cliente")
    .select("caminho, nome")
    .eq("id", arquivo)
    .is("excluido_em", null)
    .maybeSingle();
  if (!data) return new NextResponse("Arquivo não encontrado", { status: 404 });

  const { data: link } = await supabase.storage
    .from("arquivos")
    .createSignedUrl(data.caminho, 60, { download: data.nome });
  if (!link?.signedUrl)
    return new NextResponse("Arquivo indisponível", { status: 404 });
  return NextResponse.redirect(link.signedUrl);
}
