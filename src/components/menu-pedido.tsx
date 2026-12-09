"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Ban, Copy, ExternalLink, MoreVertical, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import type { EstadoAcao } from "@/lib/erros-banco";

type Acao = (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;

/** Três pontos do pedido na lista: abrir e copiar o link para todos; cancelar e excluir só para quem pode. */
export function MenuPedido({
  pedidoId,
  titulo,
  podeCancelar,
  podeExcluir,
  cancelar,
  excluir,
}: {
  pedidoId: string;
  titulo: string;
  podeCancelar: boolean;
  podeExcluir: boolean;
  cancelar: Acao;
  excluir: Acao;
}) {
  const [aberto, setAberto] = useState(false);
  const [painel, setPainel] = useState<"cancelar" | "excluir" | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const caminho = `/pedidos/${pedidoId}`;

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
    const link = `${window.location.origin}${caminho}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      window.prompt("Copie o link:", link);
    }
  }

  const item =
    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted";

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        aria-label={`Ações do pedido ${titulo}`}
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
        className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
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
            <ExternalLink className="size-4" aria-hidden="true" /> Abrir o
            pedido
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
          {podeCancelar && (
            <>
              <button
                type="button"
                role="menuitem"
                className={item}
                onClick={() =>
                  setPainel(painel === "cancelar" ? null : "cancelar")
                }
              >
                <Ban className="size-4" aria-hidden="true" /> Cancelar pedido
              </button>
              {painel === "cancelar" && (
                <FormAcao
                  acao={cancelar}
                  className="flex flex-col gap-2 px-2.5 pb-2"
                >
                  <input type="hidden" name="id" value={pedidoId} />
                  <p className="text-xs text-muted-foreground">
                    As peças são canceladas e a franquia reservada volta.
                    Confirma?
                  </p>
                  <BotaoEnviar variante="destructive" className="h-9">
                    Sim, cancelar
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
                <Trash2 className="size-4" aria-hidden="true" /> Excluir pedido
              </button>
              {painel === "excluir" && (
                <FormAcao
                  acao={excluir}
                  className="flex flex-col gap-2 px-2.5 pb-2"
                >
                  <input type="hidden" name="id" value={pedidoId} />
                  <p className="text-xs text-muted-foreground">
                    O pedido sai da lista e não volta. Confirma?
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
