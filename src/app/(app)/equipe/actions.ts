"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";

/** O navegador avisa que a pessoa está com o sistema aberto (a cada minuto). */
export async function registrarPresenca(): Promise<void> {
  const { pessoa } = await obterSessao();
  if (!pessoa) return;
  const supabase = await criarClienteServidor();
  await supabase.rpc("registrar_presenca");
}

/** "Aparecer como off-line": a pessoa escolhe se os colegas veem que ela está online. */
export async function definirAparecerOnline(
  _estado: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const { pessoa } = await obterSessao();
  if (!pessoa) return { erro: "Entre para continuar." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_aparecer_online", {
    p_aparecer: form.get("aparecer") === "sim",
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/equipe", "layout");
  return { ok: "Salvo." };
}

const uuid = z.string().uuid();

/** Dono e gestão escolhem o gestor direto de alguém (vazio = sem gestor). */
export async function definirGestor(
  _estado: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const { ativo } = await obterSessao();
  if (!ativo) return { erro: "Entre para continuar." };
  const membro = uuid.safeParse(form.get("membro"));
  const bruto = String(form.get("gestor") ?? "");
  const gestor = bruto === "" ? null : uuid.safeParse(bruto);
  if (!membro.success || (gestor && !gestor.success))
    return { erro: "Escolha uma pessoa da lista." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_gestor", {
    p_membro: membro.data,
    p_gestor: gestor?.success ? gestor.data : null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/equipe", "layout");
  return { ok: "Gestor atualizado." };
}
