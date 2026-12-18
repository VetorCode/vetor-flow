"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { COOKIE_CLIENTE_FOCO, carteiraDaEquipe } from "@/lib/cliente-foco";
import { COOKIE_EMPRESA, empresasDoCliente } from "@/lib/empresa-ativa";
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

/** Cliente com mais de uma empresa: guarda qual delas está aberta no portal (só aceita as dele). */
export async function trocarEmpresa(form: FormData) {
  const id = z.string().uuid().parse(form.get("empresa"));
  const minhas = await empresasDoCliente();
  if (!minhas.some((e) => e.id === id)) return;
  (await cookies()).set(COOKIE_EMPRESA, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  redirect("/");
}

/** Equipe: escolhe um cliente da carteira para ver só o que é dele; vazio volta a mostrar todos. */
export async function focarCliente(form: FormData) {
  const bruto = form.get("cliente");
  const jar = await cookies();
  if (typeof bruto !== "string" || bruto === "") {
    jar.delete(COOKIE_CLIENTE_FOCO);
  } else {
    const id = z.string().uuid().parse(bruto);
    const carteira = await carteiraDaEquipe();
    if (!carteira.some((c) => c.id === id)) return;
    jar.set(COOKIE_CLIENTE_FOCO, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  revalidatePath("/", "layout");
}
