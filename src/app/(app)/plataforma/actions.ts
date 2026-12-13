"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";

const uuid = z.string().uuid();

/** Suspende ou reativa uma agência. Quem pode é decidido pelo banco (administrador da plataforma). */
export async function definirStatusAgencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const agencia = uuid.safeParse(form.get("agencia"));
  const status = z.enum(["ativa", "suspensa"]).safeParse(form.get("status"));
  if (!agencia.success || !status.success) return { erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_definir_status_agencia", {
    p_agencia: agencia.data,
    p_status: status.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/plataforma");
  return {
    ok: status.data === "suspensa" ? "Agência suspensa." : "Agência reativada.",
  };
}

export async function definirPlanoAgencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const agencia = uuid.safeParse(form.get("agencia"));
  const plano = z
    .enum(["interno", "teste", "essencial", "profissional"])
    .safeParse(form.get("plano"));
  if (!agencia.success || !plano.success) return { erro: "Dados inválidos." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_definir_plano_agencia", {
    p_agencia: agencia.data,
    p_plano: plano.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/plataforma");
  return { ok: "Plano atualizado." };
}
