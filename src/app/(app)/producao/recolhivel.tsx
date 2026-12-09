"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Linha do topo (visões e atalhos) com o botão "Filtros": os filtros detalhados
 * ficam recolhidos até a pessoa abrir, para a tela não ficar poluída.
 */
export function Recolhivel({
  topo,
  ativos,
  children,
}: {
  topo: React.ReactNode;
  ativos: number;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {topo}
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-controls="filtros-producao"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm",
            aberto || ativos > 0
              ? "border-primary bg-accent font-semibold text-accent-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          {aberto ? (
            <ChevronDown className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          Filtros{ativos > 0 ? ` (${ativos})` : ""}
        </button>
      </div>
      <div id="filtros-producao" hidden={!aberto}>
        {children}
      </div>
    </div>
  );
}
