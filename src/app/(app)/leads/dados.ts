import { notFound } from "next/navigation";
import { temPermissao } from "@/lib/permissoes";
import {
  MESES_PADRAO_RECORRENCIA,
  valorFinalDaProposta,
} from "@/lib/propostas";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export type LeadLinha = {
  id: string;
  empresa: string;
  contato_nome: string | null;
  contato_email: string | null;
  contato_telefone: string | null;
  origem: string;
  responsavel_id: string | null;
  etapa: string;
  motivo_perda: string | null;
  valor_estimado: number | string | null;
  proxima_acao: string | null;
  proxima_acao_em: string | null;
  observacoes: string | null;
  cliente_id: string | null;
  indicado_por_nome: string | null;
  indicado_por_telefone: string | null;
  indicacao_comissao: string | null;
};

export const COLUNAS_LEAD =
  "id, empresa, contato_nome, contato_email, contato_telefone, origem, responsavel_id, etapa, motivo_perda, valor_estimado, proxima_acao, proxima_acao_em, observacoes, cliente_id, indicado_por_nome, indicado_por_telefone, indicacao_comissao";

/** Só a equipe com "propostas.editar" (o comercial) entra; o banco confere de novo (RLS). */
export async function exigirAcessoComercial() {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "propostas.editar")
  )
    notFound();
  return { ativo, supabase: await criarClienteServidor() };
}

export type Responsavel = { id: string; nome: string };

/** Membros ativos da agência, para escolher o responsável do lead. */
export async function carregarResponsaveis(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  agencia: string,
): Promise<Responsavel[]> {
  const { data: ms } = await supabase
    .from("membros")
    .select("id, pessoa_id")
    .eq("agencia_id", agencia)
    .eq("ativo", true)
    .is("excluido_em", null);
  const { data: ps } = await supabase
    .from("pessoas")
    .select("id, nome")
    .in(
      "id",
      (ms ?? []).map((m) => m.pessoa_id as string),
    );
  return (ms ?? [])
    .map((m) => ({
      id: m.id as string,
      nome: (ps?.find((p) => p.id === m.pessoa_id)?.nome as string) ?? "—",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export type ValoresDosLeads = Map<string, { total: number; propostas: number }>;

/**
 * O valor do lead é a soma das propostas ligadas a ele (valor final de cada uma, sem as
 * recusadas), com a recorrência contada pelo prazo (12 meses quando não há prazo). Só vale quando a soma passa de zero; senão fica o valor estimado à mão.
 */
export async function carregarValoresDosLeads(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  agencia: string,
): Promise<ValoresDosLeads> {
  const { data: ps } = await supabase
    .from("propostas")
    .select("id, lead_id, status")
    .eq("agencia_id", agencia)
    .not("lead_id", "is", null)
    .neq("status", "recusada")
    .is("excluido_em", null);
  const ids = (ps ?? []).map((p) => p.id as string);
  const mapa: ValoresDosLeads = new Map();
  if (!ids.length) return mapa;
  const { data: is } = await supabase
    .from("proposta_itens")
    .select(
      "proposta_id, quantidade, valor_unitario, periodicidade, incluido, prazo",
    )
    .eq("agencia_id", agencia)
    .in("proposta_id", ids)
    .is("excluido_em", null);
  for (const p of ps ?? []) {
    const itens = (is ?? []).filter(
      (i) => i.proposta_id === p.id,
    ) as unknown as Parameters<typeof valorFinalDaProposta>[0];
    const total =
      valorFinalDaProposta(itens, MESES_PADRAO_RECORRENCIA)?.total ?? 0;
    const lead = p.lead_id as string;
    const atual = mapa.get(lead) ?? { total: 0, propostas: 0 };
    mapa.set(lead, {
      total: atual.total + total,
      propostas: atual.propostas + 1,
    });
  }
  return mapa;
}

/** Valor do lead: a soma das propostas ligadas; sem proposta com valor, o estimado à mão. */
export function valorDoLead(
  l: Pick<LeadLinha, "id" | "valor_estimado">,
  valores: ValoresDosLeads,
): number | null {
  const soma = valores.get(l.id)?.total ?? 0;
  if (soma > 0) return soma;
  return l.valor_estimado == null ? null : Number(l.valor_estimado);
}
