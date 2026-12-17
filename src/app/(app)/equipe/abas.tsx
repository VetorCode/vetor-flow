"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ABAS = [
  { href: "/equipe", rotulo: "Pessoas" },
  { href: "/equipe/organograma", rotulo: "Organograma" },
];

export function AbasEquipe() {
  const caminho = usePathname();
  return (
    <nav
      aria-label="Equipe"
      className="-mx-1 flex gap-1 overflow-x-auto border-b"
    >
      {ABAS.map((a) => {
        const ativo =
          a.href === "/equipe"
            ? caminho === "/equipe" ||
              /^\/equipe\/(?!organograma)/.test(caminho)
            : caminho.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativo ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
              ativo
                ? "border-primary font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {a.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
