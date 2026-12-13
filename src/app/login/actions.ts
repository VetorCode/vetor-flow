"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { origemDoSite } from "@/lib/site";
import { mensagemErroAuth, validarNovaSenha } from "@/lib/senha";
import { caminhoSeguro } from "@/lib/texto";

export type EstadoLogin = {
  erro?: string;
  aviso?: string;
  email?: string;
  nome?: string;
};

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Digite um e-mail válido.");

export async function entrarComSenha(
  _: EstadoLogin,
  form: FormData,
): Promise<EstadoLogin> {
  const email = emailSchema.safeParse(form.get("email"));
  const senha = String(form.get("senha") ?? "");
  if (!email.success) return { erro: email.error.issues[0].message };
  if (!senha) return { erro: "Digite a senha.", email: email.data };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.data,
    password: senha,
  });
  if (error) {
    return {
      erro:
        error.code === "email_not_confirmed"
          ? "Confirme seu e-mail antes de entrar. O link foi enviado quando você criou a conta."
          : "E-mail ou senha incorretos. Se você sempre entrou por link, use “Esqueci minha senha” para criar uma.",
      email: email.data,
    };
  }
  redirect(caminhoSeguro(form.get("proximo")));
}

export async function enviarLinkMagico(
  _: EstadoLogin,
  form: FormData,
): Promise<EstadoLogin> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { erro: email.error.issues[0].message };

  const origem = await origemDoSite();
  const proximo = caminhoSeguro(form.get("proximo"));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      // o link só serve para quem já tem conta; conta nova é pela tela de cadastro
      shouldCreateUser: false,
      emailRedirectTo: `${origem}/auth/callback?proximo=${encodeURIComponent(proximo)}`,
    },
  });
  // Mesma resposta com ou sem conta, para não revelar quem está cadastrado.
  if (error?.status === 429)
    return { erro: mensagemErroAuth(undefined, 429), email: email.data };
  return {
    aviso:
      "Se houver uma conta com esse e-mail, o link de acesso chega em instantes.",
    email: email.data,
  };
}

export async function criarConta(
  _: EstadoLogin,
  form: FormData,
): Promise<EstadoLogin> {
  const nome = String(form.get("nome") ?? "").trim();
  const email = emailSchema.safeParse(form.get("email"));
  const base = {
    nome,
    email: email.success ? email.data : String(form.get("email") ?? ""),
  };
  if (nome.length < 2) return { ...base, erro: "Digite seu nome." };
  if (!email.success) return { ...base, erro: email.error.issues[0].message };
  const erroSenha = validarNovaSenha(
    form.get("senha"),
    form.get("confirmacao"),
  );
  if (erroSenha) return { ...base, erro: erroSenha };

  const origem = await origemDoSite();
  const proximo = caminhoSeguro(form.get("proximo"));
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password: String(form.get("senha")),
    options: {
      data: { nome },
      emailRedirectTo: `${origem}/auth/callback?proximo=${encodeURIComponent(proximo)}`,
    },
  });
  if (error)
    return { ...base, erro: mensagemErroAuth(error.code, error.status) };

  // E-mail já cadastrado: o Supabase responde "sucesso" sem enviar nada (para não
  // revelar contas), com a lista de identidades vazia. Avisamos em vez de esperar um e-mail.
  if (data.user && data.user.identities?.length === 0) {
    return { ...base, erro: mensagemErroAuth("user_already_exists") };
  }

  // Com confirmação de e-mail desligada, a sessão já vem pronta.
  if (data.session) redirect(proximo);
  return {
    ...base,
    aviso: `Conta criada. Enviamos um link para ${email.data} para confirmar o e-mail. Depois disso, é só entrar com e-mail e senha.`,
  };
}

export async function recuperarSenha(
  _: EstadoLogin,
  form: FormData,
): Promise<EstadoLogin> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { erro: email.error.issues[0].message };

  const origem = await origemDoSite();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${origem}/auth/callback?proximo=/conta/senha`,
  });
  if (error?.status === 429)
    return { erro: mensagemErroAuth(undefined, 429), email: email.data };
  return {
    aviso:
      "Se houver uma conta com esse e-mail, chega em instantes um link para você criar a senha nova.",
    email: email.data,
  };
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Entrar ou criar conta com o Google. O botão só aparece com LOGIN_GOOGLE=1 (depois de o Google
 * estar ligado no Supabase). A volta é a mesma dos e-mails: /auth/callback troca o código pela sessão.
 */
export async function entrarComGoogle(form: FormData) {
  const origem = await origemDoSite();
  const proximo = caminhoSeguro(form.get("proximo"));
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origem}/auth/callback?proximo=${encodeURIComponent(proximo)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?erro=google");
  redirect(data.url);
}
