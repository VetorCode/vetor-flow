"use client";

import { useOptimistic, useTransition } from "react";
import { focarCliente } from "@/app/(app)/actions";
import type { ClienteDaCarteira } from "@/lib/cliente-foco";
import { cn } from "@/lib/utils";

/**
 * Menu lateral da equipe: "Todos" (padrão) ou um cliente da carteira. Ao escolher um, o sistema
 * inteiro passa a mostrar só o que é dele.
 */
export function FocoCliente({
  clientes,
  emFoco,
}: {
  clientes: ClienteDaCarteira[];
  emFoco: string | null;
}) {
  const [, iniciar] = useTransition();
  const [atual, definir] = useOptimistic(emFoco);
  if (!clientes.length) return null;

  function escolher(id: string | null) {
    iniciar(async () => {
      definir(id);
      const form = new FormData();
      form.set("cliente", id ?? "");
      await focarCliente(form);
    });
  }

  const item = (id: string | null, nome: string) => (
    <li key={id ?? "todos"}>
      <button
        type="button"
        onClick={() => escolher(id)}
        title={nome}
        aria-pressed={atual === id}
        className={cn(
          "w-full truncate rounded-md px-2.5 py-1.5 text-left text-[13px]",
          atual === id
            ? "bg-accent font-semibold text-accent-foreground"
            : "text-secondary-foreground hover:bg-muted",
        )}
      >
        {nome}
      </button>
    </li>
  );

  return (
    <nav
      aria-label="Clientes da carteira"
      className="flex flex-col gap-0.5 group-data-[modo=icones]/menu:hidden"
    >
      <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        Clientes
      </div>
      <ul className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
        {item(null, "Todos os clientes")}
        {clientes.map((c) => item(c.id, c.nome))}
      </ul>
    </nav>
  );
}
