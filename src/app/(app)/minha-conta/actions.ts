"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { EstadoAcao } from "@/lib/erros-banco";

/** Liga ou desliga os avisos por e-mail da própria pessoa. Os avisos dentro do sistema continuam. */
export async function salvarNotificacoes(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const eu = data?.claims?.sub;
  if (!eu) return { erro: "Sua sessão expirou. Entre de novo." };
  const avisos = form.get("avisos_por_email") === "on";

  // sem upsert: a coluna pessoa_id não aceita alteração; atualiza e, se a linha não existe, cria
  const { data: atualizadas, error } = await supabase
    .from("pessoas_dados")
    .update({ avisos_por_email: avisos })
    .eq("pessoa_id", eu)
    .select("pessoa_id");
  let falhou = Boolean(error);
  if (!error && !atualizadas?.length) {
    const { error: e2 } = await supabase
      .from("pessoas_dados")
      .insert({ pessoa_id: eu, avisos_por_email: avisos });
    falhou = Boolean(e2);
  }
  if (falhou) return { erro: "Não foi possível salvar. Tente de novo." };
  revalidatePath("/minha-conta/notificacoes");
  return {
    ok: avisos ? "Avisos por e-mail ligados." : "Avisos por e-mail desligados.",
  };
}
