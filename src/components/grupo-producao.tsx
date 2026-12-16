"use client";

import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** "Produção" no menu: os serviços (Design, Audiovisual...) ficam recolhidos até clicar na setinha. */
export function GrupoProducao({
  item,
  servicos,
}: {
  item: ReactNode;
  servicos: ReactNode;
}) {
  const naProducao = usePathname().startsWith("/producao");
  const [aberto, setAberto] = useState<boolean | null>(null);
  const visivel = aberto ?? naProducao;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="relative">
        {item}
        <button
          type="button"
          onClick={() => setAberto(!visivel)}
          aria-expanded={visivel}
          aria-label={visivel ? "Recolher serviços" : "Mostrar serviços"}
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
      {visivel && servicos}
    </div>
  );
}
