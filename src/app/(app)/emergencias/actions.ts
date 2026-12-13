"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";

const schema = z.object({
  id: z.string().uuid(),
  nota: z.string().trim().max(1000, "A anotação passa de 1.000 letras."),
});

/** A agência registra que cuidou da emergência. */
export async function atenderEmergencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = schema.safeParse({
    id: form.get("id"),
    nota: form.get("nota") ?? "",
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("atender_emergencia", {
    p_id: r.data.id,
    p_nota: r.data.nota || null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/emergencias");
  revalidatePath("/painel");
  return { ok: "Emergência marcada como atendida." };
}
