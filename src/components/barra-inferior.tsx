"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  CheckSquare,
  LayoutGrid,
  ListChecks,
  Menu,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Botao = {
  href: string;
  rotulo: string;
  icone: React.ReactNode;
  selo?: number;
};

/** Barra de botões do celular, estilo app: fica colada embaixo, com o botão de novo pedido em destaque. */
export function BarraInferior({
  equipe,
  podeCriarPedido,
  podeSolicitar,
  naoLidas,
}: {
  equipe: boolean;
  podeCriarPedido: boolean;
  podeSolicitar: boolean;
  naoLidas: number;
}) {
  const caminho = usePathname();
  const icone = "size-5";
  const botoes: Botao[] = equipe
    ? [
        {
          href: "/painel",
          rotulo: "Painel",
          icone: <LayoutGrid className={icone} />,
        },
        {
          href: "/minha-semana",
          rotulo: "Semana",
          icone: <CheckSquare className={icone} />,
        },
        {
          href: "/pedidos",
          rotulo: "Pedidos",
          icone: <ListChecks className={icone} />,
        },
        {
          href: "/producao",
          rotulo: "Produção",
          icone: <CalendarDays className={icone} />,
        },
        {
          href: "/mais",
          rotulo: "Mais",
          icone: <Menu className={icone} />,
          selo: naoLidas,
        },
      ]
    : [
        {
          href: "/portal/painel",
          rotulo: "Painel",
          icone: <LayoutGrid className={icone} />,
        },
        {
          href: "/",
          rotulo: "Aprovações",
          icone: <CheckSquare className={icone} />,
        },
        {
          href: "/portal/pedidos",
          rotulo: "Pedidos",
          icone: <ListChecks className={icone} />,
        },
        {
          href: "/portal/producao",
          rotulo: "Produção",
          icone: <CalendarDays className={icone} />,
        },
        { href: "/mais", rotulo: "Mais", icone: <Menu className={icone} /> },
      ];
  const novoHref = equipe
    ? podeCriarPedido
      ? "/pedidos/novo"
      : null
    : podeSolicitar
      ? "/portal/pedidos/novo"
      : null;

  return (
    <>
      {novoHref && caminho !== novoHref && !caminho.startsWith("/mais") && (
        <Link
          href={novoHref}
          aria-label="Novo pedido"
          className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95 md:hidden"
        >
          <Plus className="size-6" aria-hidden="true" />
        </Link>
      )}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {botoes.map((b) => {
          const ativo =
            b.href === "/"
              ? caminho === "/"
              : caminho === b.href || caminho.startsWith(`${b.href}/`);
          return (
            <Link
              key={b.href}
              href={b.href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium active:bg-muted",
                ativo ? "text-primary" : "text-muted-foreground",
              )}
            >
              <span className="relative">
                {b.icone}
                {b.selo ? (
                  <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground">
                    {b.selo > 99 ? "99+" : b.selo}
                  </span>
                ) : null}
              </span>
              {b.rotulo}
              {ativo && (
                <span className="absolute top-0 h-0.5 w-10 rounded-full bg-primary" />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
