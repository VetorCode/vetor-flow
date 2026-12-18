"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { lerVisual } from "../../clientes/[id]/assinaturas/visual";
import { publicarNaFila } from "../../clientes/[id]/assinaturas/publicadas-actions";

const SEM_LIBERACAO = {
  erro: "A agência ainda não liberou a edição das assinaturas para a sua empresa.",
};

/** Empresa aberta no portal, só se a agência liberou o cliente a operar. O banco confere de novo (RLS). */
async function empresaLiberada(clienteId: string) {
  if (!z.uuid().safeParse(clienteId).success) return null;
  const { ativo } = await obterSessao();
  if (ativo?.cargo.tipo !== "cliente" || ativo.agencia.status !== "ativa")
    return null;
  const { ativa } = await empresaAtiva();
  if (!ativa || ativa.id !== clienteId) return null;
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("assinaturas_email")
    .select("habilitada, cliente_opera")
    .eq("agencia_id", ativo.agencia.id)
    .eq("cliente_id", ativa.id)
    .is("excluido_em", null)
    .maybeSingle<{ habilitada: boolean; cliente_opera: boolean }>();
  if (!data?.habilitada || !data.cliente_opera) return null;
  return { agencia: ativo.agencia.id, empresa: ativa, supabase };
}

export async function publicarAssinaturaDoCliente(
  clienteId: string,
  form: FormData,
): Promise<EstadoAcao> {
  const liberada = await empresaLiberada(clienteId);
  if (!liberada) return SEM_LIBERACAO;
  const { data: ficha } = await liberada.supabase
    .from("clientes")
    .select("site, localizacao, redes")
    .eq("id", clienteId)
    .maybeSingle<{
      site: string | null;
      localizacao: string | null;
      redes: Record<string, unknown> | null;
    }>();
  return publicarNaFila(
    {
      cliente: {
        id: clienteId,
        nome: liberada.empresa.nome,
        site: ficha?.site ?? null,
        localizacao: ficha?.localizacao ?? null,
        redes: ficha?.redes ?? null,
      },
      agencia: liberada.agencia,
    },
    form,
    ["/portal/assinatura"],
  );
}

export async function retirarAssinaturaDoCliente(
  clienteId: string,
  assinatura: string,
): Promise<EstadoAcao> {
  if (!z.uuid().safeParse(assinatura).success)
    return { erro: "Não foi possível identificar a assinatura." };
  const liberada = await empresaLiberada(clienteId);
  if (!liberada) return SEM_LIBERACAO;
  const { data, error } = await liberada.supabase
    .from("assinaturas_publicadas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", assinatura)
    .eq("agencia_id", liberada.agencia)
    .eq("cliente_id", clienteId)
    .is("excluido_em", null)
    .select("id")
    .maybeSingle();
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data) return { erro: "Essa assinatura já saiu da fila." };
  revalidatePath("/portal/assinatura");
  return { ok: "Assinatura retirada da fila." };
}

export async function salvarModeloDoCliente(
  clienteId: string,
  _estado: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const liberada = await empresaLiberada(clienteId);
  if (!liberada) return SEM_LIBERACAO;
  const { data: ficha } = await liberada.supabase
    .from("clientes")
    .select("site")
    .eq("id", clienteId)
    .maybeSingle<{ site: string | null }>();
  const { visual, erro } = lerVisual(form, ficha?.site ?? null);
  if (!visual) return { erro };
  const { error } = await liberada.supabase.rpc(
    "salvar_visual_assinatura_cliente",
    {
      p_cliente: clienteId,
      p_logo_url: visual.logo_url,
      p_rodape: visual.rodape,
      p_fundo_modelo: visual.fundo,
      p_textura_modelo: visual.textura,
      p_layout_modelo: visual.layout,
      p_cor_destaque: visual.destaque,
    },
  );
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/portal/assinatura");
  return { ok: "Modelo salvo." };
}
