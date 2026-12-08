"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";

export async function aceitarConvite(_: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return { erro: "Convite inválido." };

  const supabase = await criarClienteServidor();
  const { data: agencia, error } = await supabase.rpc("aceitar_convite", { p_convite: id.data });
  if (error) return { erro: traduzirErroBanco(error) };

  // entra direto na agência do convite (mesmo que a pessoa já esteja em outra)
  await supabase.rpc("trocar_agencia", { p_agencia: agencia });
  await supabase.auth.refreshSession();
  redirect("/");
}

/** Sai e volta para o login já apontando para o convite. */
export async function sairParaConvite(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect(id.success ? `/login?proximo=${encodeURIComponent(`/convite/${id.data}`)}` : "/login");
}
