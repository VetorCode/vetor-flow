"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Copy,
  ExternalLink,
  MoreVertical,
  Trash2,
} from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import type { EstadoAcao } from "@/lib/erros-banco";

type Acao = (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;

/**
 * Menu de três pontos da tarefa: ações rápidas sem abrir a peça.
 * O que cada pessoa pode fazer é decidido pelo banco; os botões só aparecem para quem pode.
 */
export function MenuTarefa({
  pedidoId,
  pecaId,
  tarefaId,
  titulo,
  prazo,
  podePrazo,
  podeExcluir,
  compacto = false,
  definirPrazo,
  excluir,
}: {
  pedidoId: string;
  pecaId: string | null;
  tarefaId: string;
  titulo: string;
  prazo: string | null;
  podePrazo: boolean;
  podeExcluir: boolean;
  /** Botão menor, para dentro de cartões. */
  compacto?: boolean;
  definirPrazo: Acao;
  excluir: Acao;
}) {
  const [aberto, setAberto] = useState(false);
  const [painel, setPainel] = useState<"prazo" | "excluir" | null>(null);
  const [copiado, setCopiado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const caminho = pecaId
    ? `/pedidos/${pedidoId}?peca=${pecaId}&etapa=${tarefaId}`
    : `/pedidos/${pedidoId}`;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    const fechar = () => setAberto(false);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${caminho}`,
      );
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      window.prompt("Copie o link:", `${window.location.origin}${caminho}`);
    }
  }

  const item =
    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted";

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        aria-label={`Ações da tarefa ${titulo}`}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPos({
            top: r.bottom + 4,
            left: Math.max(8, Math.min(r.right - 256, window.innerWidth - 264)),
          });
          setAberto((v) => !v);
          setPainel(null);
        }}
        className={`flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground ${compacto ? "size-7" : "size-9"}`}
      >
        <MoreVertical className="size-4" aria-hidden="true" />
      </button>
      {aberto && pos && (
        <div
          role="menu"
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 w-64 rounded-lg border bg-card p-1 shadow-lg"
        >
          <Link
            href={caminho}
            role="menuitem"
            className={item}
            onClick={() => setAberto(false)}
          >
            <ExternalLink className="size-4" aria-hidden="true" /> Abrir a peça
          </Link>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={copiar}
          >
            <Copy className="size-4" aria-hidden="true" />{" "}
            {copiado ? "Link copiado!" : "Copiar link"}
          </button>
          {podePrazo && (
            <>
              <button
                type="button"
                role="menuitem"
                className={item}
                onClick={() => setPainel(painel === "prazo" ? null : "prazo")}
              >
                <CalendarDays className="size-4" aria-hidden="true" /> Mudar
                prazo
              </button>
              {painel === "prazo" && (
                <FormAcao
                  acao={definirPrazo}
                  className="flex flex-wrap items-center gap-2 px-2.5 pb-2"
                >
                  <input type="hidden" name="pedido_id" value={pedidoId} />
                  <input type="hidden" name="id" value={tarefaId} />
                  <label className="sr-only" htmlFor={`prazo-${tarefaId}`}>
                    Novo prazo
                  </label>
                  <input
                    id={`prazo-${tarefaId}`}
                    type="date"
                    name="prazo"
                    defaultValue={prazo ?? ""}
                    className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
                  />
                  <BotaoEnviar variante="outline" className="h-9">
                    Salvar
                  </BotaoEnviar>
                </FormAcao>
              )}
            </>
          )}
          {podeExcluir && (
            <>
              <button
                type="button"
                role="menuitem"
                className={`${item} text-destructive`}
                onClick={() =>
                  setPainel(painel === "excluir" ? null : "excluir")
                }
              >
                <Trash2 className="size-4" aria-hidden="true" /> Excluir tarefa
              </button>
              {painel === "excluir" && (
                <FormAcao
                  acao={excluir}
                  className="flex flex-col gap-2 px-2.5 pb-2"
                >
                  <input type="hidden" name="pedido_id" value={pedidoId} />
                  <input type="hidden" name="id" value={tarefaId} />
                  <p className="text-xs text-muted-foreground">
                    A etapa sai da fila da peça e não volta. Confirma?
                  </p>
                  <BotaoEnviar variante="destructive" className="h-9">
                    Sim, excluir
                  </BotaoEnviar>
                </FormAcao>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
