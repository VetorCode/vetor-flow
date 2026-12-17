"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { camposInstitucionais } from "@/lib/assinatura-email";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente } from "../../dados";
import { podeConfigurarAssinatura } from "./acesso";

export async function salvarAssinatura(
  clienteId: string,
  _estado: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const operacao = z.enum(["salvar", "habilitar", "desabilitar"]).safeParse(form.get("operacao"));
  if (!operacao.success || !z.uuid().safeParse(clienteId).success) {
    return { erro: "Não foi possível identificar a operação." };
  }

  const { cliente, agencia, podeEditar } = await carregarCliente(clienteId);
  if (!podeEditar || !await podeConfigurarAssinatura(cliente.id)) {
    return { erro: "Você não tem permissão para configurar a assinatura desta empresa." };
  }
  if (operacao.data === "habilitar" && cliente.status !== "ativo") {
    return { erro: "A assinatura só pode ser habilitada para uma empresa ativa." };
  }

  const supabase = await criarClienteServidor();
  if (operacao.data === "desabilitar") {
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
    const campos = camposInstitucionais.safeParse({
      site: form.get("site"),
      logo_url: form.get("logo_url"),
      localizacao: form.get("localizacao"),
      rodape: form.get("rodape"),
    });
    if (!campos.success) return { erro: campos.error.issues[0].message };
    const { site, logo_url, localizacao, rodape } = campos.data;
    const { error } = await supabase.rpc("salvar_assinatura_email", {
      p_cliente: clienteId,
      p_site: site,
      p_logo_url: logo_url,
      p_localizacao: localizacao,
      p_rodape: rodape,
      p_habilitada: operacao.data === "habilitar" ? true : null,
    });
    if (error) return { erro: traduzirErroBanco(error) };
  }

  revalidatePath(`/clientes/${clienteId}/assinaturas`);
  revalidatePath("/portal/assinatura");
  revalidatePath("/mais");
  return {
    ok: {
      salvar: "Configuração salva.",
      habilitar: "Assinatura disponível no portal da empresa.",
      desabilitar: "Assinatura desabilitada no portal da empresa.",
    }[operacao.data],
  };
}
