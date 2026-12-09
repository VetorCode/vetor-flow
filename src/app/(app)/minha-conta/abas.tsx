"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ABAS = [
  { href: "/minha-conta/dados", rotulo: "Dados pessoais" },
  { href: "/minha-conta/notificacoes", rotulo: "Notificações" },
  { href: "/minha-conta/acesso", rotulo: "Acesso e senha" },
];

export function AbasConta() {
  const caminho = usePathname();
  return (
    <nav
      aria-label="Minha conta"
      className="-mx-1 flex gap-1 overflow-x-auto border-b"
    >
      {ABAS.map((a) => {
        const ativo = caminho.startsWith(a.href);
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
