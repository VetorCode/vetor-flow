"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { obterSessao } from "@/lib/sessao";
import { linkDaNotificacao } from "@/lib/notificacoes";

/** Marca o aviso como lido e leva a pessoa direto para a tarefa. */
export async function abrirNotificacao(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) redirect("/notificacoes");
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("notificacoes")
    .select("tipo, pedido_id, peca_id, tarefa_id, cliente_id, lida_em")
    .eq("id", id.data)
    .maybeSingle();
  if (!data) redirect("/notificacoes");
  if (!data.lida_em) {
    await supabase
      .from("notificacoes")
      .update({ lida_em: new Date().toISOString() })
      .eq("id", id.data);
    revalidatePath("/", "layout");
  }
  const { ativo } = await obterSessao();
  redirect(
    linkDaNotificacao({ ...data, portal: ativo?.cargo.tipo === "cliente" }),
  );
}

export async function marcarTodasLidas() {
  const supabase = await criarClienteServidor();
  await supabase
    .from("notificacoes")
    .update({ lida_em: new Date().toISOString() })
    .is("lida_em", null)
    .is("excluido_em", null);
  revalidatePath("/", "layout");
}
