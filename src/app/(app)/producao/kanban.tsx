import Link from "next/link";
import { dataBr } from "@/lib/contratos";
import { iniciais } from "@/lib/producao";
import { cn } from "@/lib/utils";
import type { PecaProducao } from "./dados";
import { TipoPecaTag } from "@/components/tipo-peca-tag";
import { ChipPrioridade, Prazo, corDaEtapa } from "./comum";

/** Uma coluna por etapa do fluxo. A peça muda de coluna quando a etapa é concluída; não se arrasta. */
export function Kanban({
  pecas,
  colunas,
}: {
  pecas: PecaProducao[];
  colunas: string[];
}) {
  const concluidas = pecas.filter((p) => p.status === "concluida");
  const abertas = pecas.filter(
    (p) => p.status !== "concluida" && p.status !== "cancelada",
  );
  const todas = [
    ...colunas.map((c) => ({
      titulo: c,
      itens: abertas.filter((p) => p.etapa === c),
    })),
    ...(concluidas.length ? [{ titulo: "Concluídas", itens: concluidas }] : []),
  ];

  if (!pecas.length) {
    return (
      <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
        Nenhuma peça com esses filtros.
      </p>
    );
  }

  return (
    <div
      className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3"
      role="list"
      aria-label="Quadro por etapa"
    >
      {todas.map((col) => (
        <section
          key={col.titulo}
          role="listitem"
          aria-label={col.titulo}
          className="flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40"
        >
          <h3 className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold">
            <span className="truncate">{col.titulo}</span>
            <span className="rounded-full bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {col.itens.length}
            </span>
          </h3>
          <ul className="flex flex-1 flex-col gap-2 px-2 pb-2">
            {col.itens.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/pedidos/${p.pedidoId}`}
                  className={cn(
                    "block rounded-lg border bg-card p-3 shadow-xs hover:border-primary/50",
                    p.situacao === "atrasada" &&
                      p.status !== "concluida" &&
                      "border-l-4 border-l-destructive",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-sm leading-snug font-medium">
                      {p.titulo}
                    </span>
                    <ChipPrioridade p={p} />
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {p.cliente} · #{p.pedidoNumero}
                  </div>
                  <TipoPecaTag tipo={p.tipo} className="mt-1.5" />
                  {p.motivoDevolucao && (
                    <div className="mt-2 rounded-md bg-orange-50 px-2 py-1 text-xs text-orange-800">
                      <strong>Devolvida:</strong> {p.motivoDevolucao}
                    </div>
                  )}
                  <div className="mt-2.5 flex items-center gap-2 text-xs">
                    {p.status !== "concluida" && <Prazo p={p} />}
                    {p.dataPublicacao && (
                      <span className="text-muted-foreground">
                        publica {dataBr(p.dataPublicacao)}
                      </span>
                    )}
                    <span
                      className={cn(
                        "ml-auto flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                        p.responsavel
                          ? corDaEtapa("trabalho", "em_producao")
                          : "border border-dashed text-muted-foreground",
                      )}
                      title={p.responsavel ?? "Sem responsável"}
                    >
                      {p.responsavel ? iniciais(p.responsavel) : "?"}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
            {!col.itens.length && (
              <li className="px-2 py-4 text-center text-xs text-muted-foreground">
                Nenhuma peça
              </li>
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
