"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { SimboloVetor } from "@/components/simbolo-vetor";
import { cn } from "@/lib/utils";

type Modo = "expandido" | "icones";
const CHAVE = "vetor-flow:menu";
const ouvintes = new Set<() => void>();

function ler(): Modo {
  try {
    return localStorage.getItem(CHAVE) === "icones" ? "icones" : "expandido";
  } catch {
    return "expandido";
  }
}
function gravar(modo: Modo) {
  try {
    localStorage.setItem(CHAVE, modo);
  } catch {
    // sem armazenamento: vale só até recarregar
  }
  ouvintes.forEach((f) => f());
}
function assinar(f: () => void) {
  ouvintes.add(f);
  window.addEventListener("storage", f);
  return () => {
    ouvintes.delete(f);
    window.removeEventListener("storage", f);
  };
}

/**
 * Casca do menu lateral: expandido ou só com ícones, conforme a preferência da pessoa
 * (guardada neste aparelho). No celular o menu não aparece: há a barra de baixo.
 */
export function MenuLateral({
  marca,
  simbolo,
  children,
}: {
  marca: React.ReactNode;
  /** Marca do menu recolhido; sem ela, o símbolo do Vetor Flow. No portal do cliente vai a marca da agência. */
  simbolo?: React.ReactNode;
  children: React.ReactNode;
}) {
  const modo = useSyncExternalStore(assinar, ler, () => "expandido" as Modo);
  const rotulo = modo === "icones" ? "Expandir o menu" : "Deixar só os ícones";

  return (
    <aside
      data-modo={modo}
      className={cn(
        "group/menu hidden shrink-0 flex-col gap-5 border-r bg-sidebar py-5 md:sticky md:top-0 md:flex md:h-dvh",
        modo === "expandido" ? "w-60 px-3.5" : "w-[68px] px-2.5",
      )}
    >
      <div
        className={cn(
          "flex gap-2",
          modo === "icones"
            ? "flex-col items-center"
            : "items-center justify-between",
        )}
      >
        {/* a key faz a animação tocar de novo a cada troca de modo */}
        {modo === "icones" ? (
          (simbolo ?? <SimboloVetor key="simbolo" />)
        ) : (
          <div key="logo" className="vetor-entra px-1.5">
            {marca}
          </div>
        )}
        <button
          type="button"
          onClick={() => gravar(modo === "icones" ? "expandido" : "icones")}
          aria-label={rotulo}
          title={rotulo}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {modo === "icones" ? (
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {children}
      </div>
    </aside>
  );
}
