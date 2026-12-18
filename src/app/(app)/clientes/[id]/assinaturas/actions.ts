"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente } from "../../dados";
import { acessoAssinatura } from "./acesso";
import { lerVisual } from "./visual";

export async function salvarAssinatura(
  clienteId: string,
  _estado: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const operacao = z.enum(["salvar", "habilitar", "desabilitar", "liberar_cliente", "bloquear_cliente"]).safeParse(form.get("operacao"));
  if (!operacao.success || !z.uuid().safeParse(clienteId).success) {
    return { erro: "Não foi possível identificar a operação." };
  }

  const { cliente, agencia, podeEditar } = await carregarCliente(clienteId);
  if (!podeEditar || await acessoAssinatura(cliente.id) !== "editar") {
    return { erro: "Você não tem permissão para configurar a assinatura desta empresa." };
  }
  if (operacao.data === "habilitar" && cliente.status !== "ativo") {
    return { erro: "A assinatura só pode ser habilitada para uma empresa ativa." };
  }

  const supabase = await criarClienteServidor();
  if (operacao.data === "liberar_cliente" || operacao.data === "bloquear_cliente") {
    const { error } = await supabase.rpc("definir_cliente_opera_assinatura", {
      p_cliente: clienteId,
      p_valor: operacao.data === "liberar_cliente",
    });
    if (error) return { erro: traduzirErroBanco(error) };
  } else if (operacao.data === "desabilitar") {
    const { error, data } = await supabase
      .from("assinaturas_email")
      .update({ habilitada: false })
      .eq("agencia_id", agencia)
      .eq("cliente_id", clienteId)
      .is("excluido_em", null)
      .select("id")
      .maybeSingle();
    if (error) return { erro: traduzirErroBanco(error) };
    if (!data) return { erro: "A configuração não está disponível para edição." };
  } else {
    const { visual, erro } = lerVisual(form, cliente.site);
    if (!visual) return { erro };
    const { error } = await supabase.rpc("salvar_visual_assinatura_email", {
      p_cliente: clienteId,
      p_site: visual.site,
      p_logo_url: visual.logo_url,
      p_fundo_modelo: visual.fundo,
      p_textura_modelo: visual.textura,
      p_layout_modelo: visual.layout,
      p_cor_destaque: visual.destaque,
      p_rodape: visual.rodape,
      p_habilitada: operacao.data === "habilitar" ? true : null,
    });
    if (error) return { erro: traduzirErroBanco(error) };
  }

  revalidatePath(`/clientes/${clienteId}/assinaturas`);
  revalidatePath("/portal/assinatura");
  revalidatePath("/mais");
  return {
    ok: {
      salvar: "Modelo salvo.",
      habilitar: "Assinatura disponível no portal da empresa.",
      desabilitar: "Assinatura desabilitada no portal da empresa.",
      liberar_cliente: "A empresa já pode criar e publicar as próprias assinaturas pelo portal.",
      bloquear_cliente: "A empresa voltou a só gerar a própria assinatura.",
    }[operacao.data],
  };
}
