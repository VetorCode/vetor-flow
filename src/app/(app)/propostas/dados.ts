import { notFound } from "next/navigation";
import { temPermissao } from "@/lib/permissoes";
import type { ItemProposta, Pagamento, StatusProposta } from "@/lib/propostas";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export type PropostaLinha = {
  id: string;
  numero: number;
  slug: string;
  cliente_id: string | null;
  prospecto_nome: string | null;
  contato_nome: string | null;
  contato_email: string | null;
  contato_telefone: string | null;
  titulo: string;
  introducao: string | null;
  condicoes: string | null;
  pagamento: Pagamento;
  validade_ate: string | null;
  status: StatusProposta;
  enviada_em: string | null;
  decidida_em: string | null;
  motivo_recusa: string | null;
  contrato_id: string | null;
  atualizado_em: string;
};

/** Serviço do catálogo (ou sugerido, ainda pendente) com o que preenche o item da proposta. */
export type ServicoCatalogo = {
  id: string;
  nome: string;
  descricao: string | null;
  inclui: string[];
  valor_padrao: number | string | null;
  periodicidade_padrao: "mensal" | "vigencia" | "avulso";
};

const COLUNAS_CATALOGO =
  "id, nome, descricao, inclui, valor_padrao, periodicidade_padrao";

export type ItemLinha = ItemProposta & { id: string; proposta_id: string };

const COLUNAS =
  "id, numero, slug, cliente_id, prospecto_nome, contato_nome, contato_email, contato_telefone, titulo, introducao, condicoes, pagamento, validade_ate, status, enviada_em, decidida_em, motivo_recusa, contrato_id, atualizado_em";
const COLUNAS_ITEM =
  "id, proposta_id, titulo, descricao, inclui, etapa, prazo, incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario";

/** Só a equipe com "propostas.editar" entra; o banco confere de novo (RLS). */
export async function exigirAcessoPropostas() {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "propostas.editar")
  )
    notFound();
  return { ativo, supabase: await criarClienteServidor() };
}

export async function carregarPropostas() {
  const { ativo, supabase } = await exigirAcessoPropostas();
  const [{ data: ps }, { data: is }, { data: cs }] = await Promise.all([
    supabase
      .from("propostas")
      .select(COLUNAS)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("atualizado_em", { ascending: false }),
    supabase
      .from("proposta_itens")
      .select(COLUNAS_ITEM)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("ordem"),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null),
  ]);
  const itens = (is ?? []) as unknown as ItemLinha[];
  const nomes = new Map((cs ?? []).map((c) => [c.id, c.nome as string]));
  return {
    ativo,
    propostas: ((ps ?? []) as unknown as PropostaLinha[]).map((p) => ({
      ...p,
      destinatario:
        p.prospecto_nome ??
        (p.cliente_id ? nomes.get(p.cliente_id) : null) ??
        "—",
      itens: itens.filter((i) => i.proposta_id === p.id),
    })),
  };
}

export async function carregarProposta(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { ativo, supabase } = await exigirAcessoPropostas();
  const [
    { data: p },
    { data: is },
    { data: cs },
    { data: fs },
    { data: ss },
    { data: sg },
  ] = await Promise.all([
    supabase
      .from("propostas")
      .select(COLUNAS)
      .eq("agencia_id", ativo.agencia.id)
      .eq("id", id)
      .is("excluido_em", null)
      .maybeSingle(),
    supabase
      .from("proposta_itens")
      .select(COLUNAS_ITEM)
      .eq("agencia_id", ativo.agencia.id)
      .eq("proposta_id", id)
      .is("excluido_em", null)
      .order("ordem"),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("formatos")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("servicos")
      .select(COLUNAS_CATALOGO)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("servicos_sugeridos")
      .select(COLUNAS_CATALOGO)
      .eq("agencia_id", ativo.agencia.id)
      .eq("situacao", "pendente")
      .is("excluido_em", null)
      .order("nome"),
  ]);
  if (!p) notFound();
  const proposta = p as unknown as PropostaLinha;
  const clientes = (cs ?? []) as { id: string; nome: string }[];
  return {
    ativo,
    proposta,
    itens: (is ?? []) as unknown as ItemLinha[],
    clientes,
    formatos: (fs ?? []) as { id: string; nome: string }[],
    servicos: (ss ?? []) as unknown as ServicoCatalogo[],
    sugestoes: (sg ?? []) as unknown as ServicoCatalogo[],
    destinatario:
      proposta.prospecto_nome ??
      clientes.find((c) => c.id === proposta.cliente_id)?.nome ??
      "—",
  };
}
