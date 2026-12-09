"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, HelpCircle, Search } from "lucide-react";
import { buscar, type ItemBusca } from "@/lib/ajuda/busca";

/** Campo de busca da Central de Ajuda. O índice vem pronto do servidor. */
export function BuscaAjuda({ indice }: { indice: ItemBusca[] }) {
  const [termo, setTermo] = useState("");
  const resultados = useMemo(
    () => buscar(termo, indice).slice(0, 8),
    [termo, indice],
  );
  const buscando = termo.trim().length > 1;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="O que você quer fazer? Ex.: triar pedido, aprovar peça"
          aria-label="Buscar na Central de ajuda"
          className="h-12 w-full rounded-xl border border-input bg-card pr-4 pl-10 text-[15px] shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </div>

      {buscando && (
        <div role="region" aria-live="polite" aria-label="Resultados da busca">
          {resultados.length === 0 ? (
            <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
              Nada encontrado para “{termo.trim()}”. Tente outras palavras, como
              o nome da tela (Contratos, Produção) ou da ação (aprovar,
              convidar).
            </p>
          ) : (
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {resultados.map((r) => (
                <li key={r.href + r.titulo}>
                  <Link
                    href={r.href}
                    className="flex gap-3 p-3.5 hover:bg-muted/60"
                  >
                    {r.tipo === "artigo" ? (
                      <FileText
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    ) : (
                      <HelpCircle
                        className="mt-0.5 size-4 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        {r.titulo}
                      </span>
                      <span className="line-clamp-2 text-[13px] text-muted-foreground">
                        {r.resumo}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
