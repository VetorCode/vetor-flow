import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Crie um por requisição (nunca guarde em variável global).
 */
export async function criarClienteServidor() {
  // O cliente do Supabase lê o relógio (Date.now) para checar a validade da sessão.
  // Com Cache Components, isso só pode acontecer na hora da requisição: io() avisa o
  // Next.js e suspende durante o pré-render. Em Server Actions e rotas, resolve na hora.
  await io();
  const cookieStore = await cookies();
  const { url, chave } = supabaseEnv();

  return createServerClient(url, chave, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component: cookies são só leitura ali.
          // O proxy (src/proxy.ts) renova a sessão, então isso pode ser ignorado.
        }
      },
    },
  });
}
