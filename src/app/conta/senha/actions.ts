"use server";

import { criarClienteServidor } from "@/lib/supabase/server";
import { mensagemErroAuth, validarNovaSenha } from "@/lib/senha";

export type EstadoSenha = { erro?: string; ok?: boolean };

export async function definirSenha(_: EstadoSenha, form: FormData): Promise<EstadoSenha> {
  const erro = validarNovaSenha(form.get("senha"), form.get("confirmacao"));
  if (erro) return { erro };

  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { erro: "Sua sessão expirou. Entre de novo." };

  const { error } = await supabase.auth.updateUser({ password: String(form.get("senha")) });
  if (error) return { erro: mensagemErroAuth(error.code, error.status) };
  return { ok: true };
}
