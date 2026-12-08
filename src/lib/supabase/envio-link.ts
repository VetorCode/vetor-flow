import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Manda para um e-mail o link de acesso do Supabase (conta nova é criada sem
 * senha). Usado no convite: o convidado clica e cai direto na tela de aceite.
 *
 * Usa um cliente separado, sem cookies, para não mexer na sessão de quem convidou.
 * Os e-mails saem pelo SMTP configurado no Supabase (Resend), com os modelos em português.
 */
export async function enviarLinkDeAcesso(email: string, voltaPara: string) {
  const { url, chave } = supabaseEnv();
  const avulso = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
  });
  const { error } = await avulso.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: voltaPara },
  });
  return error ? { ok: false as const, limite: error.status === 429 } : { ok: true as const };
}
