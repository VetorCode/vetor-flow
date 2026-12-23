import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { dataBr } from "@/lib/contratos";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { STATUS_PECA, hojeIso, type StatusPeca } from "@/lib/pedidos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Publicações" };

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
  const [{ data: pecas }] = await Promise.all([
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
        <h1 className="text-[26px] font-bold tracking-tight">Publicações</h1>
        <p className="text-sm text-muted-foreground">
          O que vai ao ar nas próximas datas. O andamento de cada pedido fica em
          Pedidos.
        </p>
      </header>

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
