"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";

const uuid = z.string().uuid();

async function chamar(
  form: FormData,
  rpc: "assumir_passagem" | "concluir_passagem",
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Passagem inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc(rpc, { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/passagens");
  revalidatePath("/notificacoes");
  return {
    ok:
      rpc === "assumir_passagem" ? "Passagem assumida." : "Passagem concluída.",
  };
}

export async function assumirPassagem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  return chamar(form, "assumir_passagem");
}

export async function concluirPassagem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  return chamar(form, "concluir_passagem");
}
