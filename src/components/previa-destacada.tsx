import { Smartphone } from "lucide-react";

/**
 * "Ver como vai ficar postado": botão destacado que abre a simulação do feed.
 * Só deve ser usado em peça de Social Media (quem chama decide).
 */
export function PreviaDestacada({
  titulo = "Ver como vai ficar postado",
  children,
}: {
  titulo?: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group overflow-hidden rounded-xl border-2 border-primary/40 bg-primary/5">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/10 [&::-webkit-details-marker]:hidden">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Smartphone className="size-4" aria-hidden="true" />
        </span>
        <span className="flex-1">{titulo}</span>
        <span className="rounded-full bg-primary px-3 py-1 text-xs text-primary-foreground group-open:hidden">
          Abrir
        </span>
        <span className="hidden rounded-full border border-primary px-3 py-1 text-xs group-open:inline">
          Fechar
        </span>
      </summary>
      <div className="border-t border-primary/20 bg-card px-4 py-4">
        {children}
      </div>
    </details>
  );
}
