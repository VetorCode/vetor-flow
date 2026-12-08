import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Baixar um arquivo de referência: o RLS confere se a pessoa vê o registro; o link assinado vale 60 segundos. */
export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/pedidos/[id]/referencias/[ref]">,
) {
  const { ref } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(ref))
    return new NextResponse("Arquivo não encontrado", { status: 404 });

  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("referencias")
    .select("caminho, titulo")
    .eq("id", ref)
    .eq("tipo", "arquivo")
    .is("excluido_em", null)
    .maybeSingle();
  if (!data?.caminho)
    return new NextResponse("Arquivo não encontrado", { status: 404 });

  const { data: link } = await supabase.storage
    .from("arquivos")
    .createSignedUrl(data.caminho, 60, { download: data.titulo });
  if (!link?.signedUrl)
    return new NextResponse("Arquivo indisponível", { status: 404 });
  return NextResponse.redirect(link.signedUrl);
}
