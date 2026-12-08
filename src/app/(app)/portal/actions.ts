"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dispararAvisos } from "@/lib/avisos-email";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

const schema = z.object({
  cliente_id: z.string().uuid("Escolha para qual empresa é o pedido."),
  titulo: z
    .string()
    .trim()
    .min(2, "Dê um título ao pedido.")
    .max(120, "O título passa de 120 letras."),
  briefing: z
    .string()
    .trim()
    .min(10, "Descreva o que você precisa.")
    .max(4000, "A descrição passa de 4.000 letras."),
  objetivo: z.string().trim().max(1000, "O objetivo passa de 1.000 letras."),
  prazo: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida."),
  links: z.string().max(4000),
});

/** O cliente pede um trabalho pelo portal; o pedido cai na triagem do atendimento. */
export async function solicitarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = schema.safeParse({
    cliente_id: form.get("cliente_id"),
    titulo: form.get("titulo"),
    briefing: form.get("briefing"),
    objetivo: form.get("objetivo") ?? "",
    prazo: form.get("prazo") ?? "",
    links: form.get("links") ?? "",
  });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente")
    return { erro: "Só o cliente faz pedidos pelo portal." };

  const links = r.data.links
    .split(/[\s,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const invalidos = links.filter((l) => !/^https?:\/\/[^\s]+$/i.test(l));
  if (invalidos.length)
    return {
      erro: `Estes links não parecem válidos: ${invalidos.slice(0, 3).join(", ")}.`,
    };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("solicitar_pedido", {
    p_cliente: r.data.cliente_id,
    p_titulo: r.data.titulo,
    p_briefing: r.data.briefing,
    p_objetivo: r.data.objetivo || null,
    p_prazo_desejado: r.data.prazo || null,
    p_links: links,
  });
  if (error) return { erro: traduzirErroBanco(error) };

  revalidatePath("/", "layout");
  dispararAvisos();
  return {
    ok: "Pedido enviado! O atendimento da agência vai analisar e responder em breve.",
    link: "/",
  };
}
