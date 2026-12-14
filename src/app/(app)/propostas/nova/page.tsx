import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirAcessoPropostas } from "../dados";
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
  const filtro = (t: "clientes" | "formatos" | "servicos") =>
    supabase
      .from(t)
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome");
  const [{ data: cs }, { data: fs }, { data: ss }] = await Promise.all([
    filtro("clientes"),
    filtro("formatos"),
    filtro("servicos"),
  ]);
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
      servicos={ss ?? []}
    />
  );
}
