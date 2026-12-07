import { z } from "zod";

export const SENHA_MINIMA = 8;

/** Senha: mínimo de 8 caracteres, com letras e números. */
export const senhaSchema = z
  .string()
  .min(SENHA_MINIMA, `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
  .max(72, "Senha longa demais.")
  .refine((s) => /[a-zA-Z]/.test(s) && /\d/.test(s), "Use letras e números na senha.");

/** Confere senha e confirmação e devolve a primeira mensagem de erro, se houver. */
export function validarNovaSenha(senha: unknown, confirmacao: unknown): string | null {
  const r = senhaSchema.safeParse(senha);
  if (!r.success) return r.error.issues[0].message;
  if (senha !== confirmacao) return "As duas senhas não são iguais.";
  return null;
}

/** Traduz os erros do Supabase Auth mais comuns nas telas de senha e cadastro. */
export function mensagemErroAuth(codigo: string | undefined, status?: number): string {
  switch (codigo) {
    case "weak_password":
      return "Senha fraca. Use pelo menos 8 caracteres, com letras e números.";
    case "same_password":
      return "A nova senha precisa ser diferente da atual.";
    case "signup_disabled":
      return "O cadastro está desligado no momento. Peça um convite à sua agência.";
    case "user_already_exists":
    case "email_exists":
      return "Já existe uma conta com esse e-mail. Entre ou use “Esqueci minha senha”.";
    case "email_address_invalid":
      return "Esse e-mail não foi aceito. Confira o endereço.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Muitas tentativas. Espere um minuto e tente de novo.";
    case "reauthentication_needed":
      return "Por segurança, entre de novo antes de trocar a senha.";
    default:
      return status === 429 ? "Muitas tentativas. Espere um minuto e tente de novo." : "Não deu certo. Tente de novo.";
  }
}
