"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { focarCliente } from "@/app/(app)/actions";
import type { ClienteDaCarteira } from "@/lib/cliente-foco";
import { cn } from "@/lib/utils";

/**
 * Menu lateral da equipe: começa em "Todos os clientes"; ao clicar abre a lista da carteira
 * (com busca) e, escolhido um cliente, o sistema inteiro mostra só o que é dele.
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
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  if (!clientes.length) return null;

  function escolher(id: string | null) {
    setAberto(false);
    setBusca("");
    iniciar(async () => {
      definir(id);
      const form = new FormData();
      form.set("cliente", id ?? "");
      await focarCliente(form);
    });
  }

  const semAcento = (s: string) =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const visiveis = clientes.filter((c) =>
    semAcento(c.nome).includes(semAcento(busca.trim())),
  );
  const nomeAtual =
    clientes.find((c) => c.id === atual)?.nome ?? "Todos os clientes";

  return (
    <div ref={raiz} className="relative group-data-[modo=icones]/menu:hidden">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        title="Ver só um cliente"
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-md border bg-card px-2.5 text-left text-sm hover:bg-muted",
          atual && "border-primary/50 font-semibold",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{nomeAtual}</span>
        <ChevronsUpDown
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </button>
      {aberto && (
        <div className="absolute right-0 left-0 z-30 mt-1 overflow-hidden rounded-md border bg-popover shadow-lg">
          {clientes.length > 6 && (
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              className="h-9 w-full border-b bg-transparent px-2.5 text-sm outline-none"
            />
          )}
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {!busca.trim() && (
              <Opcao
                nome="Todos os clientes"
                marcado={atual === null}
                aoEscolher={() => escolher(null)}
              />
            )}
            {visiveis.map((c) => (
              <Opcao
                key={c.id}
                nome={c.nome}
                marcado={atual === c.id}
                aoEscolher={() => escolher(c.id)}
              />
            ))}
            {!visiveis.length && (
              <li className="px-2.5 py-2 text-xs text-muted-foreground">
                Nenhum cliente encontrado.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function Opcao({
  nome,
  marcado,
  aoEscolher,
}: {
  nome: string;
  marcado: boolean;
  aoEscolher: () => void;
}) {
  return (
    <li role="option" aria-selected={marcado}>
      <button
        type="button"
        onClick={aoEscolher}
        className={cn(
          "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] hover:bg-muted",
          marcado && "font-semibold",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{nome}</span>
        {marcado && (
          <Check className="size-3.5 text-primary" aria-hidden="true" />
        )}
      </button>
    </li>
  );
}
