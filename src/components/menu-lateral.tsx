"use client";

import { ChevronsLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type Modo = "expandido" | "icones" | "oculto";
const CHAVE = "vetor-flow:menu";
const ouvintes = new Set<() => void>();

function ler(): Modo {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "icones" || v === "oculto" ? v : "expandido";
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

const botao =
  "flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

/**
 * Casca do menu lateral: expandido, só ícones ou oculto (uma faixa fina com o botão de voltar).
 * A escolha fica guardada neste aparelho. No celular o menu não aparece (há a barra de baixo).
 */
export function MenuLateral({ children }: { children: React.ReactNode }) {
  const modo = useSyncExternalStore(assinar, ler, () => "expandido" as Modo);

  return (
    <aside
      data-modo={modo}
      className={cn(
        "group/menu hidden shrink-0 flex-col gap-5 border-r bg-sidebar py-5 md:sticky md:top-0 md:flex md:h-dvh",
        modo === "expandido" && "w-60 px-3.5",
        modo === "icones" && "w-[68px] px-2.5",
        modo === "oculto" && "w-11 items-center px-1.5",
      )}
    >
      {modo === "oculto" ? (
        <button
          type="button"
          onClick={() => gravar("expandido")}
          aria-label="Mostrar o menu"
          title="Mostrar o menu"
          className={botao}
        >
          <PanelLeftOpen className="size-4" aria-hidden="true" />
        </button>
      ) : (
        <>
          <div
            className={cn(
              "flex items-center gap-1",
              modo === "icones" ? "flex-col" : "justify-end",
            )}
          >
            <button
              type="button"
              onClick={() => gravar(modo === "icones" ? "expandido" : "icones")}
              aria-label={
                modo === "icones" ? "Expandir o menu" : "Deixar só os ícones"
              }
              title={
                modo === "icones" ? "Expandir o menu" : "Deixar só os ícones"
              }
              className={botao}
            >
              {modo === "icones" ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => gravar("oculto")}
              aria-label="Ocultar o menu"
              title="Ocultar o menu"
              className={botao}
            >
              <ChevronsLeft className="size-4" aria-hidden="true" />
            </button>
          </div>
          {children}
        </>
      )}
    </aside>
  );
}
