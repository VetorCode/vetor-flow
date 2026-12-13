"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

const schema = z.object({
  cliente_id: z.string().uuid("Escolha a empresa."),
  motivo: z
    .string()
    .trim()
    .min(10, "Explique a emergência em pelo menos 10 letras.")
    .max(1000, "O texto passa de 1.000 letras."),
  telefone: z.string().trim().max(30, "O telefone está longo demais."),
  ciente: z.literal("on", { error: "Confirme que leu o aviso." }),
});

/** O cliente aciona a emergência: avisa Atendimento, dono e gestores. Só depois de confirmar o aviso. */
export async function acionarEmergencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = schema.safeParse({
    cliente_id: form.get("cliente_id"),
    motivo: form.get("motivo"),
    telefone: form.get("telefone") ?? "",
    ciente: form.get("ciente"),
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente")
    return { erro: "Só o cliente aciona a emergência pelo portal." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("acionar_emergencia", {
    p_cliente: r.data.cliente_id,
    p_motivo: r.data.motivo,
    p_telefone: r.data.telefone || null,
  });
  if (error) return { erro: traduzirErroBanco(error) };

  revalidatePath("/portal/emergencia");
  dispararAvisos();
  return {
    ok: "Emergência enviada. A agência foi avisada agora e vai falar com você o quanto antes.",
  };
}
