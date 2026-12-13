"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco } from "@/lib/erros-banco";
import { clienteAnonimo, tokenPlausivel } from "@/lib/link-aprovacao";

export type EstadoLink = { erro?: string; feito?: "aprovar" | "ajuste" };

/** Decisão de quem abriu o link (sem login). Quem valida o código e a permissão é o banco. */
export async function decidirPorLink(
  _: EstadoLink,
  form: FormData,
): Promise<EstadoLink> {
  const token = String(form.get("token") ?? "");
  const versao = z.string().uuid().safeParse(form.get("versao"));
  const decisao = z.enum(["aprovar", "ajuste"]).safeParse(form.get("decisao"));
  const nome = String(form.get("nome") ?? "").trim();
  const comentario = String(form.get("comentario") ?? "").trim();
  if (!tokenPlausivel(token) || !versao.success || !decisao.success)
    return { erro: "Dados inválidos. Recarregue a página." };
  if (nome.length < 2)
    return { erro: "Informe seu nome para registrar a decisão." };
  if (nome.length > 120) return { erro: "Nome longo demais." };
  if (comentario.length > 1000)
    return { erro: "Comentário longo demais (até 1000 letras)." };
  if (decisao.data === "ajuste" && comentario.length < 3)
    return { erro: "Explique o que precisa ser ajustado." };

  const { error } = await clienteAnonimo().rpc("link_aprovacao_decidir", {
    p_token: token,
    p_versao: versao.data,
    p_decisao: decisao.data,
    p_comentario: comentario || undefined,
    p_nome: nome,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath(`/aprovar/${token}`);
  return { feito: decisao.data };
}
