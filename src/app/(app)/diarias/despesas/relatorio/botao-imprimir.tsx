"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Abre a impressão do navegador; em "Destino" a pessoa escolhe "Salvar como PDF". */
export function BotaoImprimir() {
  return (
    <Button type="button" size="sm" onClick={() => window.print()}>
      <Printer className="size-4" /> Imprimir ou salvar em PDF
    </Button>
  );
}
