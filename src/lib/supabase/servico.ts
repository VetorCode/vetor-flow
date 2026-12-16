import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Cliente com a chave de serviço (só no servidor, depois de conferir quem pede). Null se a chave não estiver configurada. */
export function criarClienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
