"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Cliente Supabase do navegador (usado só para enviar arquivos direto ao Storage). */
export function criarClienteNavegador() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createBrowserClient(url, chave);
}
