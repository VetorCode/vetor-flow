"use client";

import { Download } from "lucide-react";

/** Abre a janela de impressão do navegador, onde o cliente escolhe "Salvar como PDF". */
export function BotaoPdf({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      <Download className="size-4" aria-hidden="true" />
      Baixar PDF
    </button>
  );
}
