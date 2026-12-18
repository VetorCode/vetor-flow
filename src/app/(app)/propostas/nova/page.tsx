import type { Metadata } from "next";
import { Suspense } from "react";
import {
  carregarLeadsParaProposta,
  carregarPacotes,
  exigirAcessoPropostas,
  type ServicoCatalogo,
} from "../dados";
import { FormularioProposta } from "../formulario";
import { itemVazio, type DadosForm } from "../itens-form";

export const metadata: Metadata = { title: "Nova proposta" };

export default function NovaPropostaPage({
  searchParams,
}: PageProps<"/propostas/nova">) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[26px] font-bold tracking-tight">Nova proposta</h1>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ativo, supabase } = await exigirAcessoPropostas();
  // vindo de um lead: o formulário já abre com a empresa e o contato do lead
  const leadParam = (await searchParams).lead;
  const leadId =
    typeof leadParam === "string" && /^[0-9a-f-]{36}$/i.test(leadParam)
      ? leadParam
      : null;
  const { data: lead } = leadId
    ? await supabase
        .from("leads")
        .select(
          "id, empresa, contato_nome, contato_email, contato_telefone, etapa",
        )
        .eq("agencia_id", ativo.agencia.id)
        .eq("id", leadId)
        .is("excluido_em", null)
        .maybeSingle()
    : { data: null };
  const doLead =
    lead && !["ganho", "perdido"].includes(lead.etapa as string) ? lead : null;
  const filtro = (t: "clientes" | "formatos") =>
    supabase
      .from(t)
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome");
  const colunas =
    "id, nome, descricao, inclui, valor_padrao, periodicidade_padrao";
  const [{ data: cs }, { data: fs }, { data: ss }, { data: sg }] =
    await Promise.all([
      filtro("clientes"),
      filtro("formatos"),
      supabase
        .from("servicos")
        .select(colunas)
        .eq("agencia_id", ativo.agencia.id)
        .is("excluido_em", null)
        .order("nome"),
      supabase
        .from("servicos_sugeridos")
        .select(colunas)
        .eq("agencia_id", ativo.agencia.id)
        .eq("situacao", "pendente")
        .is("excluido_em", null)
        .order("nome"),
    ]);
  const pacotes = await carregarPacotes(supabase, ativo.agencia.id);
  const leads = await carregarLeadsParaProposta(supabase, ativo.agencia.id);
  const inicial: DadosForm = {
    id: null,
    cliente_id: null,
    lead_id: doLead ? (doLead.id as string) : null,
    prospecto: (doLead?.empresa as string) ?? "",
    contato_nome: (doLead?.contato_nome as string) ?? "",
    contato_email: (doLead?.contato_email as string) ?? "",
    contato_telefone: (doLead?.contato_telefone as string) ?? "",
    titulo: "",
    introducao: "",
    condicoes: "",
    validade: "",
    avista: { ativo: false, detalhe: "" },
    parcelado: { ativo: false, parcelas: "1", detalhe: "" },
    recorrente: { ativo: false, detalhe: "" },
    agrupar_por: "etapa",
    blocos: [],
    itens: [itemVazio()],
  };
  return (
    <FormularioProposta
      inicial={inicial}
      clientes={cs ?? []}
      formatos={fs ?? []}
      servicos={(ss ?? []) as unknown as ServicoCatalogo[]}
      pacotes={pacotes}
      leads={leads}
      sugestoes={(sg ?? []) as unknown as ServicoCatalogo[]}
    />
  );
}
