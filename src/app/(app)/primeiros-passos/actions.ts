"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Cada pessoa grava só a própria resposta; o banco (RLS) garante isso.

async function gravar(estado: "pendente" | "visto" | "dispensado") {
  const { pessoa, ativo } = await obterSessao();
  if (!ativo) return;
  const supabase = await criarClienteServidor();
  await supabase
    .from("tours_guiados")
    .upsert(
      { agencia_id: ativo.agencia.id, pessoa_id: pessoa.id, estado },
      { onConflict: "agencia_id,pessoa_id" },
    );
  revalidatePath("/", "layout");
}

/** Resposta do pop-up: "Fazer o tour" abre a página; "Agora não" só dispensa. */
export async function responderTour(form: FormData) {
  const fazer = form.get("resposta") === "fazer";
  await gravar(fazer ? "visto" : "dispensado");
  if (fazer) redirect("/primeiros-passos");
}

/** Pela Central de ajuda: mostra o pop-up de novo, no Painel. */
export async function reabrirTour() {
  await gravar("pendente");
  redirect("/painel");
}
