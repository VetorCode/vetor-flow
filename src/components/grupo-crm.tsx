"use client";

import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** "CRM" no menu: Leads e Propostas ficam recolhidos até clicar na setinha. */
export function GrupoCrm({
  item,
  filhos,
}: {
  item: ReactNode;
  filhos: ReactNode;
}) {
  const caminho = usePathname();
  const noCrm = ["/crm", "/leads", "/propostas"].some((p) =>
    caminho.startsWith(p),
  );
  const [aberto, setAberto] = useState<boolean | null>(null);
  const visivel = aberto ?? noCrm;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="relative">
        {item}
        <button
          type="button"
          onClick={() => setAberto(!visivel)}
          aria-expanded={visivel}
          aria-label={visivel ? "Recolher CRM" : "Mostrar Leads e Propostas"}
          className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted group-data-[modo=icones]/menu:hidden"
        >
          <ChevronDown
            className={cn(
              "size-4 transition-transform",
              !visivel && "-rotate-90",
            )}
            aria-hidden="true"
          />
        </button>
      </div>
      {visivel && filhos}
    </div>
  );
}
