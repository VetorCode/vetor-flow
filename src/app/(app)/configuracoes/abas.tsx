"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ABAS = [
  { href: "/configuracoes/membros", rotulo: "Membros e convites" },
  { href: "/configuracoes/cargos", rotulo: "Cargos" },
  { href: "/configuracoes/servicos", rotulo: "Serviços e formatos" },
  { href: "/configuracoes/pacotes", rotulo: "Pacotes" },
  { href: "/configuracoes/unidades", rotulo: "Unidades" },
  { href: "/configuracoes/identidade", rotulo: "Identidade" },
  { href: "/configuracoes/painel", rotulo: "Painel" },
];

export function AbasConfiguracoes() {
  const caminho = usePathname();
  return (
    <nav
      aria-label="Configurações"
      className="-mx-1 flex gap-1 overflow-x-auto border-b"
    >
      {ABAS.map((a) => {
        const ativo =
          caminho.startsWith(a.href) ||
          (a.href.endsWith("servicos") &&
            caminho.startsWith("/configuracoes/formatos"));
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
