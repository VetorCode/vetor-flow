import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";

/**
 * Volta dos e-mails do Supabase (link mágico, convite, recuperação de senha).
 * ?code= (PKCE) troca pela sessão; ?token_hash=&type= vai para /auth/confirmar (botão).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const proximo = caminhoSeguro(searchParams.get("proximo") ?? searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type") as EmailOtpType | null;

  // Link com token_hash: não confirma ao abrir (filtros de e-mail abrem links sozinhos).
  // Manda para a página com o botão "Confirmar".
  if (tokenHash && tipo) {
    const destino = new URL("/auth/confirmar", origin);
    destino.searchParams.set("token_hash", tokenHash);
    destino.searchParams.set("type", tipo);
    destino.searchParams.set("proximo", proximo);
    return NextResponse.redirect(destino);
  }

  const supabase = await criarClienteServidor();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  return NextResponse.redirect(new URL(ok ? proximo : "/login?erro=link", origin));
}
