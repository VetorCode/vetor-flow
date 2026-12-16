import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { dataBr } from "@/lib/contratos";
import { empresaAtiva } from "@/lib/empresa-ativa";
import {
  COR_ESTADO_PEDIDO,
  ROTULO_FASE,
  STATUS_PECA,
  faseDoCliente,
  textoPrazoCliente,
  hojeIso,
  type EstadoPedido,
  type StatusPeca,
} from "@/lib/pedidos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Produção" };

export default function ProducaoDoClientePage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const { empresas, ativa } = await empresaAtiva();
  const empresaId = empresas.length > 1 ? ativa?.id : undefined;
  const supabase = await criarClienteServidor();
  const [{ data: pedidos }, { data: pecas }] = await Promise.all([
    supabase
      .from("pedidos")
      .select(
        "id, numero, titulo, estado, prazo_prometido, prazo_sugerido, prazo_situacao, prazo_justificativa",
      )
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .in("estado", ["triagem", "em_producao"])
      .order("prazo_prometido", { ascending: true, nullsFirst: false })
      .limit(100),
    supabase
      .from("pecas")
      .select("id, pedido_id, titulo, plataforma, data_publicacao, status")
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .limit(500),
  ]);
  const hoje = hojeIso();
  // o cliente só enxerga as peças já enviadas a ele; o que está em produção aparece como fase do pedido
  const proximas = (pecas ?? []).filter(
    (p) => p.data_publicacao && String(p.data_publicacao) >= hoje,
  );
  const porMes = new Map<string, typeof proximas>();
  for (const p of proximas) {
    const mes = String(p.data_publicacao).slice(0, 7);
    porMes.set(mes, [...(porMes.get(mes) ?? []), p]);
  }
  const nomeMes = (m: string) => {
    const [a, mm] = m.split("-").map(Number);
    return new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(a, mm - 1, 1)));
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Produção</h1>
        <p className="text-sm text-muted-foreground">
          O que a equipe está produzindo e o que vai ao ar nas próximas datas.
        </p>
      </header>

      <section aria-labelledby="g-prod" className="flex flex-col gap-2">
        <h2 id="g-prod" className="text-base font-semibold">
          Em produção agora
        </h2>
        {pedidos?.length ? (
          <ul className="overflow-hidden rounded-xl border bg-card">
            {pedidos.map((p) => {
              const fase = faseDoCliente(
                p.estado as EstadoPedido,
                (pecas ?? [])
                  .filter((x) => x.pedido_id === p.id)
                  .map((x) => String(x.status)),
              );
              return (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center gap-3 border-b px-4 py-3 text-sm last:border-0"
                >
                  <span className="text-muted-foreground">#{p.numero}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p.titulo}</div>
                    {textoPrazoCliente(
                      {
                        prazo_prometido: p.prazo_prometido as string | null,
                        prazo_sugerido: p.prazo_sugerido as string | null,
                        prazo_situacao: p.prazo_situacao as string | null,
                        prazo_justificativa: p.prazo_justificativa as
                          string | null,
                      },
                      dataBr,
                    ) && (
                      <div className="text-xs text-muted-foreground first-letter:uppercase">
                        {textoPrazoCliente(
                          {
                            prazo_prometido: p.prazo_prometido as string | null,
                            prazo_sugerido: p.prazo_sugerido as string | null,
                            prazo_situacao: p.prazo_situacao as string | null,
                            prazo_justificativa: p.prazo_justificativa as
                              string | null,
                          },
                          dataBr,
                        )}
                      </div>
                    )}
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      COR_ESTADO_PEDIDO[p.estado as EstadoPedido],
                    )}
                  >
                    {ROTULO_FASE[fase]}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
            Nada em produção agora.
          </p>
        )}
      </section>

      <section aria-labelledby="g-datas" className="flex flex-col gap-3">
        <h2 id="g-datas" className="text-base font-semibold">
          Próximas publicações
        </h2>
        {porMes.size ? (
          [...porMes.entries()].map(([mes, lista]) => (
            <div key={mes} className="flex flex-col gap-1.5">
              <h3 className="text-sm font-medium text-muted-foreground capitalize">
                {nomeMes(mes)}
              </h3>
              <ul className="overflow-hidden rounded-xl border bg-card">
                {lista.map((p) => (
                  <li key={p.id} className="border-b last:border-0">
                    <Link
                      href={`/portal/pecas/${p.id}`}
                      className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
                    >
                      <span className="w-12 shrink-0 font-medium">
                        {dataBr(String(p.data_publicacao)).slice(0, 5)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{p.titulo}</div>
                        {p.plataforma && (
                          <div className="truncate text-xs text-muted-foreground">
                            {p.plataforma}
                          </div>
                        )}
                      </div>
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs">
                        {STATUS_PECA[p.status as StatusPeca]}
                      </span>
                      <ChevronRight
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
            Nenhuma publicação marcada para as próximas datas.
          </p>
        )}
      </section>
    </div>
  );
}
