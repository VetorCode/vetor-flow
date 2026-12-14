import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ETAPAS_LEAD,
  ROTULO_ETAPA_LEAD,
  ROTULO_ORIGEM_LEAD,
  acaoVencida,
  type OrigemLead,
} from "@/lib/leads";
import { hojeIso } from "@/lib/pedidos";
import {
  COLUNAS_LEAD,
  carregarResponsaveis,
  exigirAcessoComercial,
  type LeadLinha,
} from "./dados";
import { FormLead } from "./form-lead";

export const metadata: Metadata = { title: "Leads" };

export default function LeadsPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Leads</h1>
        <p className="text-sm text-muted-foreground">
          O funil do comercial: da prospecção até virar cliente.
        </p>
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
  const [{ data }, responsaveis] = await Promise.all([
    supabase
      .from("leads")
      .select(COLUNAS_LEAD)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("proxima_acao_em", { nullsFirst: false })
      .order("empresa"),
    carregarResponsaveis(supabase, ativo.agencia.id),
  ]);
  const leads = (data ?? []) as unknown as LeadLinha[];
  const hoje = hojeIso();
  const nome = (id: string | null) =>
    responsaveis.find((r) => r.id === id)?.nome;
  const abertos = leads.filter((l) => !["ganho", "perdido"].includes(l.etapa));
  const emAberto = abertos.reduce(
    (t, l) => t + Number(l.valor_estimado ?? 0),
    0,
  );

  return (
    <>
      <p className="text-sm tabular-nums">
        <strong>{abertos.length}</strong>{" "}
        {abertos.length === 1 ? "lead em aberto" : "leads em aberto"}
        {emAberto > 0 && (
          <>
            {" "}
            · <strong>{dinheiro(emAberto)}</strong> estimados
          </>
        )}
      </p>

      <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {ETAPAS_LEAD.map((e) => {
          const da = leads.filter((l) => l.etapa === e);
          return (
            <section
              key={e}
              aria-label={ROTULO_ETAPA_LEAD[e]}
              className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3"
            >
              <h2 className="text-sm font-bold">
                {ROTULO_ETAPA_LEAD[e]}{" "}
                <span className="font-normal text-muted-foreground">
                  {da.length}
                </span>
              </h2>
              {da.map((l) => (
                <Link key={l.id} href={`/leads/${l.id}`}>
                  <Card className="gap-1 p-3 hover:border-primary/40">
                    <p className="text-sm font-semibold">{l.empresa}</p>
                    <p className="text-xs text-muted-foreground">
                      {ROTULO_ORIGEM_LEAD[l.origem as OrigemLead]}
                      {nome(l.responsavel_id) && ` · ${nome(l.responsavel_id)}`}
                    </p>
                    {l.valor_estimado != null && (
                      <p className="text-xs tabular-nums">
                        {dinheiro(Number(l.valor_estimado))}
                      </p>
                    )}
                    {l.proxima_acao && (
                      <p
                        className={`text-xs ${acaoVencida(l.proxima_acao_em, hoje) ? "font-medium text-destructive" : "text-muted-foreground"}`}
                      >
                        {l.proxima_acao}
                        {l.proxima_acao_em && ` · ${dataBr(l.proxima_acao_em)}`}
                      </p>
                    )}
                    {l.motivo_perda && (
                      <p className="text-xs text-muted-foreground">
                        Motivo: {l.motivo_perda}
                      </p>
                    )}
                  </Card>
                </Link>
              ))}
            </section>
          );
        })}
      </div>

      <Card className="gap-3">
        <h2 className="text-base font-bold">Novo lead</h2>
        <FormLead responsaveis={responsaveis} />
      </Card>
    </>
  );
}
