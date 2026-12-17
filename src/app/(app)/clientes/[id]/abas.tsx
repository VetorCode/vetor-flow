"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AbasCliente({
  id,
  historico,
  contratos,
  assinaturas,
}: {
  id: string;
  historico: boolean;
  contratos: boolean;
  assinaturas: boolean;
}) {
  const caminho = usePathname();
  const base = `/clientes/${id}`;
  const abas = [
    { href: base, rotulo: "Dados" },
    { href: `${base}/equipe`, rotulo: "Equipe" },
    { href: `${base}/marca`, rotulo: "Marca" },
    ...(assinaturas ? [{ href: `${base}/assinaturas`, rotulo: "Assinaturas" }] : []),
    { href: `${base}/contatos`, rotulo: "Contatos" },
    { href: `${base}/planejamento`, rotulo: "Planejamento" },
    { href: `${base}/datas`, rotulo: "Datas" },
    { href: `${base}/acessos`, rotulo: "Acesso ao portal" },
    ...(contratos ? [{ href: `${base}/contratos`, rotulo: "Contratos" }] : []),
    { href: `${base}/reunioes`, rotulo: "Reuniões" },
    { href: `${base}/arquivos`, rotulo: "Arquivos" },
    ...(historico ? [{ href: `${base}/historico`, rotulo: "Histórico" }] : []),
  ];
  return (
    <nav
      aria-label="Ficha do cliente"
      className="-mx-1 flex gap-1 overflow-x-auto border-b"
    >
      {abas.map((a) => {
        const ativo =
          a.href === base ? caminho === base : caminho.startsWith(a.href);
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
