import { notFound } from "next/navigation";
import type { Pacote } from "@/lib/pacotes";
import { temPermissao } from "@/lib/permissoes";
import type {
  AgruparPor,
  BlocoProposta,
  ItemProposta,
  Pagamento,
  StatusProposta,
} from "@/lib/propostas";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export type PropostaLinha = {
  id: string;
  numero: number;
  slug: string;
  cliente_id: string | null;
  lead_id: string | null;
  prospecto_nome: string | null;
  contato_nome: string | null;
  contato_email: string | null;
  contato_telefone: string | null;
  titulo: string;
  introducao: string | null;
  condicoes: string | null;
  pagamento: Pagamento;
  validade_ate: string | null;
  agrupar_por: AgruparPor;
  blocos: BlocoProposta[];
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
  "id, numero, slug, cliente_id, lead_id, prospecto_nome, contato_nome, contato_email, contato_telefone, titulo, introducao, condicoes, pagamento, validade_ate, agrupar_por, blocos, status, enviada_em, decidida_em, motivo_recusa, contrato_id, atualizado_em";
const COLUNAS_ITEM =
  "id, proposta_id, titulo, descricao, inclui, etapa, grupo, secoes, prazo, incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario";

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

/** Lead que aparece nas listas e no seletor: "Empresa · Contato". */
export type OpcaoLead = {
  id: string;
  rotulo: string;
  empresa: string;
  contato: string;
};

/** Leads em aberto (e o que já está ligado, mesmo encerrado), para ligar à proposta. */
export async function carregarLeadsParaProposta(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  agencia: string,
  ligado: string | null = null,
): Promise<OpcaoLead[]> {
  const { data } = await supabase
    .from("leads")
    .select("id, empresa, contato_nome, etapa")
    .eq("agencia_id", agencia)
    .is("excluido_em", null)
    .order("empresa");
  return (data ?? [])
    .filter((l) => l.id === ligado || !["ganho", "perdido"].includes(l.etapa))
    .map((l) => ({
      id: l.id as string,
      empresa: l.empresa as string,
      contato: (l.contato_nome as string | null) ?? "",
      rotulo: l.contato_nome
        ? `${l.empresa} · ${l.contato_nome}`
        : (l.empresa as string),
    }));
}

export async function carregarPropostas() {
  const { ativo, supabase } = await exigirAcessoPropostas();
  const [{ data: ps }, { data: is }, { data: cs }, { data: ls }] =
    await Promise.all([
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
      supabase
        .from("leads")
        .select("id, empresa, contato_nome")
        .eq("agencia_id", ativo.agencia.id)
        .is("excluido_em", null),
    ]);
  const leads = new Map(
    (ls ?? []).map((l) => [
      l.id as string,
      l.contato_nome
        ? `${l.empresa} · ${l.contato_nome}`
        : (l.empresa as string),
    ]),
  );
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
      lead: p.lead_id ? (leads.get(p.lead_id) ?? null) : null,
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
    pacotes: await carregarPacotes(supabase, ativo.agencia.id),
    leads: await carregarLeadsParaProposta(
      supabase,
      ativo.agencia.id,
      proposta.lead_id,
    ),
    destinatario:
      proposta.prospecto_nome ??
      clientes.find((c) => c.id === proposta.cliente_id)?.nome ??
      "—",
  };
}

/** Pacotes da agência com os seus serviços, na ordem. */
export async function carregarPacotes(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  agencia: string,
): Promise<Pacote[]> {
  const [{ data: ps }, { data: is }] = await Promise.all([
    supabase
      .from("pacotes_servicos")
      .select("id, nome, descricao")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("pacote_itens")
      .select(
        "pacote_id, servico_id, titulo, descricao, inclui, quantidade, periodicidade, valor_unitario",
      )
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("ordem"),
  ]);
  return (ps ?? []).map((p) => ({
    id: p.id as string,
    nome: p.nome as string,
    descricao: p.descricao as string | null,
    itens: (is ?? [])
      .filter((i) => i.pacote_id === p.id)
      .map((i) => ({
        servico_id: i.servico_id as string | null,
        titulo: i.titulo as string,
        descricao: i.descricao as string | null,
        inclui: (i.inclui ?? []) as string[],
        quantidade: i.quantidade as number,
        periodicidade:
          i.periodicidade as Pacote["itens"][number]["periodicidade"],
        valor_unitario: i.valor_unitario as number | string,
      })),
  }));
}
