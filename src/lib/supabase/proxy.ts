import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

/** Rotas abertas sem login. */
const ROTAS_PUBLICAS = [
  "/login",
  "/auth",
  "/cadastro",
  "/recuperar-senha",
  "/termos",
  "/privacidade",
  "/aprovar",
  "/p",
  // avisos de serviços de fora: cada rota confere o próprio segredo
  "/api/recall",
  "/api/cron",
  "/api/assinatura-logo",
  "/api/assinatura-foto",
  "/assinatura/opencv",
];

/**
 * Renova a sessão a cada requisição e manda para /login quem não está logado.
 * É só uma conveniência de navegação: a proteção dos dados é o RLS do banco.
 */
export async function atualizarSessao(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, chave } = supabaseEnv();

  const supabase = createServerClient(url, chave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([k, v]) =>
          response.headers.set(k, v),
        );
      },
    },
  });

  // Não coloque código entre createServerClient e getClaims: getClaims valida o
  // token (assinatura) e renova a sessão quando preciso.
  const { data } = await supabase.auth.getClaims();
  const logado = !!data?.claims;

  const caminho = request.nextUrl.pathname;
  const publica = ROTAS_PUBLICAS.some(
    (r) => caminho === r || caminho.startsWith(`${r}/`),
  );

  if (!logado && !publica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search =
      caminho !== "/" ? `?proximo=${encodeURIComponent(caminho)}` : "";
    const redirect = NextResponse.redirect(destino);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}
