"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const CHAVE = "vf_tema";
const EVENTO = "vf-tema";

const escuroAgora = () => document.documentElement.classList.contains("dark");

function assinar(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
}

function aplicar(escuro: boolean) {
  document.documentElement.classList.toggle("dark", escuro);
  window.dispatchEvent(new Event(EVENTO));
}

/** Na primeira visita segue o aparelho; depois vale a escolha guardada. */
export function AplicaTema() {
  useEffect(() => {
    try {
      const guardado = localStorage.getItem(CHAVE);
      const escuro =
        guardado !== null
          ? guardado === "escuro"
          : window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (escuro !== escuroAgora()) aplicar(escuro);
    } catch {
      /* navegador sem armazenamento: fica no tema atual */
    }
  }, []);
  return null;
}

/** Botão deslizante de modo claro e escuro. */
export function SeletorTema({
  className,
  soIcone = false,
}: {
  className?: string;
  /** Menu recolhido: só o botão, sem o texto. */
  soIcone?: boolean;
}) {
  const escuro = useSyncExternalStore(assinar, escuroAgora, () => false);

  function alternar() {
    const novo = !escuro;
    try {
      localStorage.setItem(CHAVE, novo ? "escuro" : "claro");
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
    aplicar(novo);
  }

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
        className,
      )}
    >
      {!soIcone && (
        <span id="rotulo-tema" className="flex-1 text-secondary-foreground">
          Modo escuro
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={escuro}
        aria-label="Modo escuro"
        aria-labelledby={soIcone ? undefined : "rotulo-tema"}
        title={escuro ? "Voltar ao modo claro" : "Usar o modo escuro"}
        onClick={alternar}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          escuro ? "border-primary bg-primary" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "flex size-5 items-center justify-center rounded-full bg-card text-foreground shadow-sm transition-transform",
            escuro ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        >
          {escuro ? (
            <Moon className="size-3" aria-hidden />
          ) : (
            <Sun className="size-3" aria-hidden />
          )}
        </span>
      </button>
    </div>
  );
}
