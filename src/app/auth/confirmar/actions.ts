"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";
import type { EstadoAcao } from "@/lib/erros-banco";

const TIPOS: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Confirma o link do e-mail só quando a pessoa clica no botão. Filtros de
 * segurança de e-mail abrem os links sozinhos; se a confirmação fosse ao abrir,
 * eles gastariam o link antes da pessoa.
 */
export async function confirmarLink(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const tokenHash = String(form.get("token_hash") ?? "");
  const tipo = String(form.get("type") ?? "") as EmailOtpType;
  if (!tokenHash || !TIPOS.includes(tipo)) return { erro: "Link incompleto. Peça um novo e-mail." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo });
  if (error) {
    return {
      erro: "Este link já foi usado ou expirou. Se você já confirmou, é só entrar com e-mail e senha.",
    };
  }
  redirect(caminhoSeguro(form.get("destino")));
}
