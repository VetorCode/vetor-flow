"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";

export type EstadoLogin = { erro?: string; aviso?: string; email?: string };

const emailSchema = z.string().trim().toLowerCase().email("Digite um e-mail válido.");

export async function entrarComSenha(_: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const email = emailSchema.safeParse(form.get("email"));
  const senha = String(form.get("senha") ?? "");
  if (!email.success) return { erro: email.error.issues[0].message };
  if (!senha) return { erro: "Digite a senha.", email: email.data };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password: senha });
  if (error) {
    return {
      erro:
        error.code === "email_not_confirmed"
          ? "Confirme seu e-mail antes de entrar."
          : "E-mail ou senha incorretos.",
      email: email.data,
    };
  }
  redirect(caminhoSeguro(form.get("proximo")));
}

export async function enviarLinkMagico(_: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { erro: email.error.issues[0].message };

  const origem = await origemDoSite();
  const proximo = caminhoSeguro(form.get("proximo"));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      // Acesso só por convite: o link mágico não cria conta nova.
      shouldCreateUser: false,
      emailRedirectTo: `${origem}/auth/callback?proximo=${encodeURIComponent(proximo)}`,
    },
  });
  // Mesma resposta com ou sem conta, para não revelar quem está cadastrado.
  if (error?.status === 429) return { erro: "Muitas tentativas. Espere um minuto.", email: email.data };
  return { aviso: "Se houver uma conta com esse e-mail, o link de acesso chega em instantes.", email: email.data };
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

async function origemDoSite() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}
