"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { cpfValido, soDigitos, telefoneValido } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";

export type EstadoPerfil = { erro?: string; ok?: boolean };

const nomeSchema = z
  .string()
  .trim()
  .min(2, "Escreva seu nome.")
  .max(120, "Nome longo demais.");

/**
 * Grava em pessoas_dados sem "upsert": o upsert reescreve pessoa_id no UPDATE, e essa coluna
 * não tem permissão de alteração. Tenta atualizar a linha; se ainda não existe, cria.
 */
async function gravarDados(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  eu: string,
  campos: {
    cpf?: string | null;
    avisos_por_email?: boolean;
    perfil_completo_em: string;
  },
) {
  const { data, error } = await supabase
    .from("pessoas_dados")
    .update(campos)
    .eq("pessoa_id", eu)
    .select("pessoa_id");
  if (error || data?.length) return error;
  const { error: erroCriar } = await supabase
    .from("pessoas_dados")
    .insert({ pessoa_id: eu, ...campos });
  return erroCriar;
}

export async function salvarPerfil(
  _: EstadoPerfil,
  form: FormData,
): Promise<EstadoPerfil> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const eu = data?.claims?.sub;
  if (!eu) return { erro: "Sua sessão expirou. Entre de novo." };

  const primeiro = form.get("primeiro") === "1";
  const proximo = caminhoSeguro(form.get("proximo"));
  const agora = new Date().toISOString();

  // "Preencher depois": só registra que a pessoa já foi perguntada.
  if (form.get("decisao") === "depois") {
    const { error } = await supabase
      .from("pessoas_dados")
      .upsert({ pessoa_id: eu, perfil_completo_em: agora });
    if (error) return { erro: "Não foi possível continuar. Tente de novo." };
    redirect(proximo);
  }

  const nome = nomeSchema.safeParse(form.get("nome"));
  if (!nome.success) return { erro: nome.error.issues[0].message };

  const cpf = soDigitos(form.get("cpf"));
  if (cpf && !cpfValido(cpf))
    return { erro: "Esse CPF não parece válido. Confira os números." };
  const telefone = soDigitos(form.get("telefone"));
  if (telefone && !telefoneValido(telefone))
    return { erro: "Informe o WhatsApp com DDD, por exemplo (62) 99999-8888." };

  const avatar = String(form.get("avatar") ?? "");
  if (avatar && !new RegExp(`^${eu}/[A-Za-z0-9._-]+$`).test(avatar))
    return { erro: "Foto inválida. Escolha outra." };

  const mudancas: {
    nome: string;
    telefone: string | null;
    avatar_url?: string;
  } = { nome: nome.data, telefone: telefone || null };
  if (avatar) mudancas.avatar_url = avatar;
  const { error: e1 } = await supabase
    .from("pessoas")
    .update(mudancas)
    .eq("id", eu);
  if (e1) return { erro: "Não foi possível salvar seus dados. Tente de novo." };

  const e2 = await gravarDados(supabase, eu, {
    cpf: cpf || null,
    avisos_por_email: form.get("avisos_por_email") === "on",
    perfil_completo_em: agora,
  });
  if (e2) {
    return {
      erro:
        e2.code === "23505"
          ? "Esse CPF já está cadastrado em outra conta."
          : "Não foi possível salvar o CPF. Tente de novo.",
    };
  }

  if (primeiro) redirect(proximo);
  return { ok: true };
}
