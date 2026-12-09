"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { sair } from "@/app/login/actions";

/** Sair da conta com confirmação: o primeiro toque pergunta, o segundo sai. */
export function BotaoSair({ grande = false }: { grande?: boolean }) {
  const [perguntando, setPerguntando] = useState(false);
  const altura = grande ? "h-12 text-sm" : "h-9 text-sm";

  if (!perguntando) {
    return (
      <button
        type="button"
        onClick={() => setPerguntando(true)}
        className={`flex ${altura} items-center justify-center gap-2 rounded-md border px-4 font-medium text-muted-foreground hover:bg-muted hover:text-foreground ${grande ? "w-full rounded-xl" : ""}`}
      >
        <LogOut className="size-4" aria-hidden="true" /> Sair
      </button>
    );
  }
  return (
    <form
      action={sair}
      role="alertdialog"
      aria-label="Confirmar saída"
      className={`flex flex-wrap items-center gap-2 rounded-md border bg-card p-2 ${grande ? "w-full rounded-xl" : ""}`}
    >
      <span className="flex-1 basis-40 px-1 text-sm">
        Sair do Vetor Flow neste aparelho?
      </span>
      <button
        type="button"
        onClick={() => setPerguntando(false)}
        className="h-9 rounded-md border px-3 text-sm font-medium hover:bg-muted"
      >
        Cancelar
      </button>
      <button
        type="submit"
        className="h-9 rounded-md bg-destructive px-3 text-sm font-semibold text-white hover:opacity-90"
      >
        Sim, sair
      </button>
    </form>
  );
}
