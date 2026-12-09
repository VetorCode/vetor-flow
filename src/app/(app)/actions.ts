"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Troca a agência ativa. O banco confere o vínculo; depois o token é renovado
 * para levar o novo claim agencia_id (é dele que o RLS lê a agência).
 */
export async function trocarAgencia(form: FormData) {
  const agencia = z.string().uuid().parse(form.get("agencia"));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("trocar_agencia", {
    p_agencia: agencia,
  });
  if (error) throw new Error("Não foi possível trocar de agência.");
  await supabase.auth.refreshSession();
  revalidatePath("/", "layout");
  redirect("/");
}
