import type { Metadata } from "next";
import { Suspense } from "react";
import {
  carregarPacotes,
  exigirAcessoPropostas,
  type ServicoCatalogo,
} from "../dados";
import { FormularioProposta } from "../formulario";
import { itemVazio, type DadosForm } from "../itens-form";

export const metadata: Metadata = { title: "Nova proposta" };

export default function NovaPropostaPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[26px] font-bold tracking-tight">Nova proposta</h1>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const { ativo, supabase } = await exigirAcessoPropostas();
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
  const inicial: DadosForm = {
    id: null,
    cliente_id: null,
    prospecto: "",
    contato_nome: "",
    contato_email: "",
    contato_telefone: "",
    titulo: "",
    introducao: "",
    condicoes: "",
    validade: "",
    avista: { ativo: false, detalhe: "" },
    parcelado: { ativo: false, parcelas: "1", detalhe: "" },
    recorrente: { ativo: false, detalhe: "" },
    itens: [itemVazio()],
  };
  return (
    <FormularioProposta
      inicial={inicial}
      clientes={cs ?? []}
      formatos={fs ?? []}
      servicos={(ss ?? []) as unknown as ServicoCatalogo[]}
      pacotes={pacotes}
      sugestoes={(sg ?? []) as unknown as ServicoCatalogo[]}
    />
  );
}
