import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Bloco que abre e fecha (sem JavaScript, é um <details>). Fechado mostra só o título e um resumo
 * de uma linha; aberto mostra tudo. Serve para textos longos, como o briefing.
 */
export function Recolhivel({
  titulo,
  resumo,
  children,
  aberto = false,
  className,
}: {
  titulo: React.ReactNode;
  /** Primeira linha do texto, mostrada só enquanto está fechado. */
  resumo?: string | null;
  children: React.ReactNode;
  aberto?: boolean;
  className?: string;
}) {
  return (
    <details open={aberto} className={cn("group", className)}>
      <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{titulo}</span>
          {resumo && (
            <span className="mt-0.5 line-clamp-1 block text-sm text-muted-foreground group-open:hidden">
              {resumo}
            </span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground group-hover:bg-muted">
          <span className="group-open:hidden">Expandir</span>
          <span className="hidden group-open:inline">Recolher</span>
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
