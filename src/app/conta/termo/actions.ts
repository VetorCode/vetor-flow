"use server";

import { redirect } from "next/navigation";
import { VERSAO_TERMO } from "@/lib/termo";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";

export type EstadoTermo = { erro?: string };

/** Registra o aceite da versão atual do termo (uma vez por versão e por pessoa). */
export async function aceitarTermo(_: EstadoTermo, form: FormData): Promise<EstadoTermo> {
  if (form.get("aceito") !== "on")
    return { erro: "Marque a caixa para confirmar que leu e concorda." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const eu = data?.claims?.sub;
  if (!eu) return { erro: "Sua sessão expirou. Entre de novo." };

  const { error } = await supabase
    .from("aceites_termos")
    .insert({ pessoa_id: eu, versao: VERSAO_TERMO });
  // 23505: já tinha aceitado esta versão (clique repetido); segue em frente
  if (error && error.code !== "23505")
    return { erro: "Não foi possível registrar o aceite. Tente de novo." };

  redirect(caminhoSeguro(form.get("proximo")));
}
