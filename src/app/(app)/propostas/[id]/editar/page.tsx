import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarProposta } from "../../dados";
import { FormularioProposta } from "../../formulario";
import { novaChave, type DadosForm } from "../../itens-form";

export const metadata: Metadata = { title: "Editar proposta" };

export default function EditarPropostaPage({
  params,
}: PageProps<"/propostas/[id]/editar">) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[26px] font-bold tracking-tight">Editar proposta</h1>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const {
    proposta: p,
    itens,
    clientes,
    formatos,
    servicos,
    sugestoes,
    pacotes,
    leads,
  } = await carregarProposta(id);
  if (p.status === "aprovada" || p.status === "recusada")
    redirect(`/propostas/${p.id}`);
  const pg = p.pagamento ?? {};
  const inicial: DadosForm = {
    id: p.id,
    cliente_id: p.cliente_id,
    lead_id: p.lead_id,
    prospecto: p.prospecto_nome ?? "",
    contato_nome: p.contato_nome ?? "",
    contato_email: p.contato_email ?? "",
    contato_telefone: p.contato_telefone ?? "",
    titulo: p.titulo,
    introducao: p.introducao ?? "",
    condicoes: p.condicoes ?? "",
    validade: p.validade_ate ?? "",
    avista: { ativo: !!pg.avista?.ativo, detalhe: pg.avista?.detalhe ?? "" },
    parcelado: {
      ativo: !!pg.parcelado?.ativo,
      parcelas: String(pg.parcelado?.parcelas ?? 1),
      detalhe: pg.parcelado?.detalhe ?? "",
    },
    recorrente: {
      ativo: !!pg.recorrente?.ativo,
      detalhe: pg.recorrente?.detalhe ?? "",
    },
    agrupar_por: p.agrupar_por ?? "etapa",
    blocos: p.blocos ?? [],
    itens: itens.map((i) => ({
      chave: novaChave(),
      titulo: i.titulo,
      descricao: i.descricao ?? "",
      inclui: (i.inclui ?? []).join("\n"),
      etapa: i.etapa ?? "",
      grupo: i.grupo ?? "",
      secoes: i.secoes ?? [],
      prazo: i.prazo ?? "",
      incluido: i.incluido,
      vinculo: i.formato_id
        ? `formato:${i.formato_id}`
        : i.servico_id
          ? `servico:${i.servico_id}`
          : i.sugestao_id
            ? `sugestao:${i.sugestao_id}`
            : "",
      quantidade: String(i.quantidade),
      periodicidade: i.periodicidade,
      valor: String(i.valor_unitario).replace(".", ","),
    })),
  };
  const caminhos = (p.blocos ?? []).flatMap((b) =>
    b.imagens.map((x) => x.caminho),
  );
  const previas: Record<string, string> = {};
  if (caminhos.length) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.storage
      .from("arquivos")
      .createSignedUrls(caminhos, 3600);
    for (const x of data ?? [])
      if (x.path && x.signedUrl) previas[x.path] = x.signedUrl;
  }
  return (
    <FormularioProposta
      previas={previas}
      inicial={inicial}
      clientes={clientes}
      formatos={formatos}
      servicos={servicos}
      sugestoes={sugestoes}
      pacotes={pacotes}
      leads={leads}
    />
  );
}
