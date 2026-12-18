import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilePlus2, Plus, Target } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card } from "@/components/ui/card";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ETAPAS_LEAD,
  ROTULO_ETAPA_LEAD,
  acaoVencida,
  type EtapaLead,
} from "@/lib/leads";
import { hojeIso } from "@/lib/pedidos";
import {
  STATUS_EM_ABERTO,
  diasParada,
  MESES_PADRAO_RECORRENCIA,
  valorFinalDaProposta,
} from "@/lib/propostas";
import { carregarPropostas } from "../propostas/dados";
import {
  COLUNAS_LEAD,
  carregarValoresDosLeads,
  valorDoLead,
  exigirAcessoComercial,
  type LeadLinha,
} from "../leads/dados";

export const metadata: Metadata = { title: "CRM" };

export default function CrmPage() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">CRM</h1>
          <p className="text-sm text-muted-foreground">
            Resumo comercial: o funil de leads e as propostas em andamento.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/leads/novo"
            className={buttonVariants({ variant: "outline" })}
          >
            <Plus className="size-4" /> Novo lead
          </Link>
          <Link href="/propostas/nova" className={buttonVariants()}>
            <Plus className="size-4" /> Nova proposta
          </Link>
        </div>
      </header>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const { ativo, supabase } = await exigirAcessoComercial();
  const [{ data }, { propostas }, valores] = await Promise.all([
    supabase
      .from("leads")
      .select(COLUNAS_LEAD)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null),
    carregarPropostas(),
    carregarValoresDosLeads(supabase, ativo.agencia.id),
  ]);
  const leads = (data ?? []) as unknown as LeadLinha[];
  const hoje = hojeIso();

  const leadsAbertos = leads.filter(
    (l) => !["ganho", "perdido"].includes(l.etapa),
  );
  const valorLeads = leadsAbertos.reduce(
    (t, l) => t + (valorDoLead(l, valores) ?? 0),
    0,
  );
  const acoesVencidas = leadsAbertos
    .filter((l) => acaoVencida(l.proxima_acao_em, hoje))
    .sort((a, b) =>
      (a.proxima_acao_em ?? "").localeCompare(b.proxima_acao_em ?? ""),
    );

  const abertas = propostas.filter((p) => STATUS_EM_ABERTO.includes(p.status));
  const aprovadas = propostas.filter((p) => p.status === "aprovada");
  const recusadas = propostas.filter((p) => p.status === "recusada");
  const somaFinal = (l: typeof propostas) =>
    l.reduce(
      (t, p) =>
        t +
        (valorFinalDaProposta(p.itens, MESES_PADRAO_RECORRENCIA)?.total ?? 0),
      0,
    );
  const decididas = aprovadas.length + recusadas.length;
  const taxa = decididas
    ? Math.round((aprovadas.length / decididas) * 100)
    : null;
  const paradas = abertas
    .filter((p) => p.status !== "rascunho")
    .map((p) => ({ p, dias: diasParada(p.atualizado_em, hoje) }))
    .filter((x) => x.dias > 0)
    .sort((a, b) => b.dias - a.dias);

  const cartoes: [string, string, string][] = [
    [
      "Leads em aberto",
      String(leadsAbertos.length),
      `${dinheiro(valorLeads)} estimados`,
    ],
    [
      "Propostas em aberto",
      dinheiro(somaFinal(abertas)),
      `${abertas.length} proposta${abertas.length === 1 ? "" : "s"}`,
    ],
    [
      "Aprovadas",
      dinheiro(somaFinal(aprovadas)),
      `${aprovadas.length} proposta${aprovadas.length === 1 ? "" : "s"}`,
    ],
    [
      "Taxa de aprovação",
      taxa === null ? "—" : `${taxa}%`,
      `${aprovadas.length} de ${decididas} decididas`,
    ],
  ];

  const maior = Math.max(
    1,
    ...ETAPAS_LEAD.map((e) => leads.filter((l) => l.etapa === e).length),
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cartoes.map(([rotulo, valor, detalhe]) => (
          <Card key={rotulo} className="gap-1 p-4">
            <p className="text-xs text-muted-foreground">{rotulo}</p>
            <p className="text-2xl font-bold tabular-nums">{valor}</p>
            <p className="text-xs text-muted-foreground">{detalhe}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <h2 className="text-base font-bold">Funil de leads</h2>
          <ul className="flex flex-col gap-2">
            {ETAPAS_LEAD.map((e: EtapaLead) => {
              const da = leads.filter((l) => l.etapa === e);
              const valor = da.reduce(
                (t, l) => t + (valorDoLead(l, valores) ?? 0),
                0,
              );
              return (
                <li key={e} className="flex flex-col gap-1">
                  <Link
                    href={`/leads?etapa=${e}`}
                    className="flex items-baseline justify-between gap-2 text-sm hover:underline"
                  >
                    <span>{ROTULO_ETAPA_LEAD[e]}</span>
                    <span className="tabular-nums text-muted-foreground">
                      <strong className="text-foreground">{da.length}</strong>
                      {valor > 0 && ` · ${dinheiro(valor)}`}
                    </span>
                  </Link>
                  <div className="h-2 rounded-full bg-muted">
                    <div
                      className={`h-2 rounded-full ${e === "perdido" ? "bg-rose-400" : e === "ganho" ? "bg-emerald-500" : "bg-primary"}`}
                      style={{ width: `${(da.length / maior) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="gap-3">
          <h2 className="text-base font-bold">Precisa de atenção</h2>
          {acoesVencidas.length === 0 && paradas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nada atrasado. Todas as próximas ações e propostas estão em dia.
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {acoesVencidas.slice(0, 6).map((l) => (
                <li key={l.id}>
                  <Link
                    href={`/leads/${l.id}`}
                    className="flex justify-between gap-2 hover:underline"
                  >
                    <span>
                      <strong>{l.empresa}</strong> · {l.proxima_acao}
                    </span>
                    <span className="shrink-0 text-destructive">
                      venceu {dataBr(l.proxima_acao_em as string)}
                    </span>
                  </Link>
                </li>
              ))}
              {paradas.slice(0, 6).map(({ p, dias }) => (
                <li key={p.id}>
                  <Link
                    href={`/propostas/${p.id}/editar`}
                    className="flex justify-between gap-2 hover:underline"
                  >
                    <span>
                      Proposta <strong>{p.destinatario}</strong> parada
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      há {dias} dias
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/leads">
          <Card className="flex-row items-center gap-3 p-4 hover:border-primary/40">
            <Target className="size-6 text-primary" aria-hidden="true" />
            <div>
              <p className="font-semibold">Leads</p>
              <p className="text-sm text-muted-foreground">
                Lista e quadro do funil, com busca e filtros.
              </p>
            </div>
          </Card>
        </Link>
        <Link href="/propostas">
          <Card className="flex-row items-center gap-3 p-4 hover:border-primary/40">
            <FilePlus2 className="size-6 text-primary" aria-hidden="true" />
            <div>
              <p className="font-semibold">Propostas</p>
              <p className="text-sm text-muted-foreground">
                Monte, envie o link e acompanhe.
              </p>
            </div>
          </Card>
        </Link>
      </div>
    </>
  );
}
