"use client";

import { useRef } from "react";
import { PERIODOS, type FiltrosPainel } from "@/lib/painel";

const seletor = "h-10 min-w-0 rounded-md border bg-card px-2.5 text-sm";

/** Filtros no topo do painel: mudou, aplica na hora (a URL guarda a escolha). */
export function FiltrosDoPainel({
  clientes,
  filtros,
}: {
  clientes: { id: string; nome: string }[];
  filtros: FiltrosPainel;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const aplicar = () => ref.current?.requestSubmit();
  const filtrado =
    filtros.cliente || filtros.gravidade !== 1 || filtros.dias !== 30;

  return (
    <form
      ref={ref}
      method="get"
      action="/painel"
      className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3"
    >
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground sm:max-w-xs">
        Cliente
        <select
          name="cliente"
          defaultValue={filtros.cliente ?? ""}
          onChange={aplicar}
          className={seletor}
        >
          <option value="">Todos os clientes</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Mostrar
        <select
          name="gravidade"
          defaultValue={String(filtros.gravidade)}
          onChange={aplicar}
          className={seletor}
        >
          <option value="1">Todos os alertas</option>
          <option value="2">Alertas e críticos</option>
          <option value="3">Só críticos</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Período
        <select
          name="dias"
          defaultValue={String(filtros.dias)}
          onChange={aplicar}
          className={seletor}
        >
          {PERIODOS.map((d) => (
            <option key={d} value={d}>
              {d} dias
            </option>
          ))}
        </select>
      </label>
      {filtrado && (
        <a
          href="/painel"
          className="h-10 content-center px-1 text-sm font-medium text-primary hover:underline"
        >
          Limpar filtros
        </a>
      )}
      <noscript>
        <button type="submit" className="h-10 rounded-md border px-3 text-sm">
          Aplicar
        </button>
      </noscript>
    </form>
  );
}
