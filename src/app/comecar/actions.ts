"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { gerarSlug } from "@/lib/texto";

export type EstadoCriar = { erro?: string; nome?: string };

const nomeSchema = z.string().trim().min(2, "Use pelo menos 2 letras.").max(120, "Nome longo demais.");

export async function criarAgencia(_: EstadoCriar, form: FormData): Promise<EstadoCriar> {
  const nome = nomeSchema.safeParse(form.get("nome"));
  if (!nome.success) return { erro: nome.error.issues[0].message };
  const slug = gerarSlug(nome.data);
  if (slug.length < 3) return { erro: "Use um nome com pelo menos 3 letras ou números.", nome: nome.data };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("criar_agencia", { p_nome: nome.data, p_slug: slug });
  if (error) {
    return {
      erro: error.code === "23505" ? "Já existe uma agência com esse nome." : "Não foi possível criar a agência.",
      nome: nome.data,
    };
  }
  // novo token, agora com o claim agencia_id
  await supabase.auth.refreshSession();
  redirect("/");
}
