import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Baixar uma versão: confere (pelo RLS) se a pessoa pode ver o registro e redireciona
 * para um link assinado do Storage que vale 60 segundos.
 */
export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/pedidos/[id]/versoes/[versao]">,
) {
  const { versao } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(versao))
    return new NextResponse("Arquivo não encontrado", { status: 404 });

  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("versoes")
    .select("caminho, nome")
    .eq("id", versao)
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
