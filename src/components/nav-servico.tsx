"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { aparenciaDoServico } from "@/lib/servicos";
import { cn } from "@/lib/utils";

/** Item do menu para um tipo de demanda (serviço): abre a Produção só com as peças dele. */
export function NavServico({
  id,
  nome,
  icone,
  cor,
}: {
  id: string;
  nome: string;
  icone?: string | null;
  cor?: string | null;
}) {
  const caminho = usePathname();
  const servico = useSearchParams().get("servico");
  const ativo = caminho === "/producao" && servico === id;
  const { Icone, cor: tom } = aparenciaDoServico(nome, icone, cor);
  return (
    <Link
      href={`/producao?servico=${id}`}
      title={nome}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-md py-1.5 pr-2.5 pl-6 text-[13px] group-data-[modo=icones]/menu:justify-center group-data-[modo=icones]/menu:px-2.5",
        ativo
          ? "bg-accent font-semibold text-accent-foreground"
          : "text-secondary-foreground hover:bg-muted",
      )}
    >
      <span
        className="flex size-5 shrink-0 items-center justify-center rounded"
        style={{ backgroundColor: `${tom}1f`, color: tom }}
      >
        <Icone className="size-3.5" aria-hidden="true" />
      </span>
      <span className="truncate group-data-[modo=icones]/menu:hidden">
        {nome}
      </span>
    </Link>
  );
}
