/* eslint-disable @next/next/no-img-element -- links assinados do Storage; o otimizador do Next não se aplica */
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquarePlus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dataHoraBr } from "@/lib/arquivos";
import { cn } from "@/lib/utils";
import {
  anotarArte,
  removerAnotacao,
  resolverAnotacao,
} from "@/app/(app)/pedidos/actions";

export type AnotacaoArte = {
  id: string;
  x: number;
  y: number;
  texto: string;
  autor: string;
  origem: "equipe" | "cliente";
  criado_em: string;
  resolvida: boolean;
  podeRemover: boolean;
};

/**
 * A arte com comentários em cima: clique em qualquer ponto para marcar e comentar; os pontos
 * aparecem numerados e a lista fica ao lado. Quem só acompanha vê os pontos sem poder marcar.
 */
export function AnotadorImagem({
  url,
  nome,
  versaoId,
  arquivoId,
  pedidoId,
  anotacoes,
  podeComentar,
  podeResolver,
}: {
  url: string;
  nome: string;
  versaoId: string;
  /** Qual arquivo da versão (vazio = o primeiro). */
  arquivoId?: string;
  pedidoId: string;
  anotacoes: AnotacaoArte[];
  podeComentar: boolean;
  podeResolver: boolean;
}) {
  const router = useRouter();
  const imagem = useRef<HTMLImageElement>(null);
  const [rascunho, setRascunho] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [texto, setTexto] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function marcar(e: React.MouseEvent<HTMLImageElement>) {
    if (!podeComentar) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(
      100,
      Math.max(0, ((e.clientX - r.left) / r.width) * 100),
    );
    const y = Math.min(
      100,
      Math.max(0, ((e.clientY - r.top) / r.height) * 100),
    );
    setRascunho({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    setSelecionada(null);
    setErro(null);
  }

  async function enviar() {
    if (!rascunho) return;
    setOcupado(true);
    const r = await anotarArte({
      pedido_id: pedidoId,
      versao_id: versaoId,
      arquivo_id: arquivoId,
      x: rascunho.x,
      y: rascunho.y,
      texto,
    });
    setOcupado(false);
    if (r.erro) {
      setErro(r.erro);
      return;
    }
    setRascunho(null);
    setTexto("");
    router.refresh();
  }

  async function agir(acao: "resolver" | "reabrir" | "remover", id: string) {
    setOcupado(true);
    const r =
      acao === "remover"
        ? await removerAnotacao({ pedido_id: pedidoId, id })
        : await resolverAnotacao({
            pedido_id: pedidoId,
            id,
            resolvida: acao === "resolver",
          });
    setOcupado(false);
    if (r.erro) setErro(r.erro);
    else router.refresh();
  }

  const abertas = anotacoes.filter((a) => !a.resolvida).length;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex flex-col items-center gap-2">
        <div className="relative inline-block max-w-full rounded-lg bg-muted/50">
          <img
            ref={imagem}
            src={url}
            alt={nome}
            draggable={false}
            onClick={marcar}
            className={cn(
              "block max-h-[65vh] w-auto max-w-full rounded-lg select-none",
              podeComentar && "cursor-crosshair",
            )}
          />
          {anotacoes.map((a, i) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelecionada(a.id === selecionada ? null : a.id)}
              aria-label={`Comentário ${i + 1}: ${a.texto}`}
              style={{ left: `${a.x}%`, top: `${a.y}%` }}
              className={cn(
                "absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold shadow-md",
                a.resolvida
                  ? "bg-green-600 text-white opacity-70"
                  : a.origem === "cliente"
                    ? "bg-amber-500 text-white"
                    : "bg-primary text-primary-foreground",
                selecionada === a.id &&
                  "z-10 scale-125 ring-2 ring-offset-1 ring-foreground",
              )}
            >
              {i + 1}
            </button>
          ))}
          {rascunho && (
            <span
              aria-hidden
              style={{ left: `${rascunho.x}%`, top: `${rascunho.y}%` }}
              className="absolute z-10 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-dashed border-primary bg-white text-primary shadow-md"
            >
              <MessageSquarePlus className="size-3.5" />
            </span>
          )}
        </div>
        {podeComentar && !rascunho && (
          <p className="text-xs text-muted-foreground">
            Clique em qualquer ponto da imagem para comentar ali.
          </p>
        )}
      </div>

      <aside
        aria-label="Comentários na arte"
        className="flex min-h-0 flex-col gap-3 md:max-h-[65vh]"
      >
        <h4 className="text-sm font-semibold">
          Comentários na arte
          {anotacoes.length > 0 &&
            ` (${abertas} aberto${abertas === 1 ? "" : "s"})`}
        </h4>
        {rascunho && (
          <div className="flex flex-col gap-2 rounded-lg border-2 border-primary/40 bg-card p-3">
            <label htmlFor={`nota-${versaoId}`} className="text-xs font-medium">
              Comentário neste ponto
            </label>
            <textarea
              id={`nota-${versaoId}`}
              autoFocus
              rows={3}
              maxLength={2000}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="O que precisa mudar aqui?"
              className="rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={enviar}
                disabled={ocupado || !texto.trim()}
              >
                Comentar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRascunho(null);
                  setTexto("");
                  setErro(null);
                }}
                disabled={ocupado}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
        {erro && (
          <p role="alert" className="text-xs text-destructive">
            {erro}
          </p>
        )}
        {anotacoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum comentário na arte ainda.
          </p>
        ) : (
          <ol className="flex min-h-0 flex-col gap-2 overflow-y-auto">
            {anotacoes.map((a, i) => (
              <li
                key={a.id}
                className={cn(
                  "rounded-lg border bg-card px-3 py-2 text-sm",
                  selecionada === a.id &&
                    "border-foreground ring-1 ring-foreground",
                  a.resolvida && "opacity-60",
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelecionada(a.id === selecionada ? null : a.id)
                  }
                  className="block w-full text-left"
                >
                  <span className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white",
                        a.resolvida
                          ? "bg-green-600"
                          : a.origem === "cliente"
                            ? "bg-amber-500"
                            : "bg-primary",
                      )}
                    >
                      {i + 1}
                    </span>
                    <strong className="truncate text-foreground">
                      {a.autor}
                    </strong>
                    <span className="shrink-0">{dataHoraBr(a.criado_em)}</span>
                  </span>
                  <span
                    className={cn(
                      "block whitespace-pre-wrap",
                      a.resolvida && "line-through",
                    )}
                  >
                    {a.texto}
                  </span>
                </button>
                {(podeResolver || a.podeRemover) && (
                  <div className="mt-1.5 flex items-center gap-3 text-xs">
                    {podeResolver && (
                      <button
                        type="button"
                        onClick={() =>
                          agir(a.resolvida ? "reabrir" : "resolver", a.id)
                        }
                        disabled={ocupado}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-50"
                      >
                        {a.resolvida ? (
                          <RotateCcw className="size-3" />
                        ) : (
                          <Check className="size-3" />
                        )}
                        {a.resolvida ? "Reabrir" : "Resolver"}
                      </button>
                    )}
                    {a.podeRemover && (
                      <button
                        type="button"
                        onClick={() => agir("remover", a.id)}
                        disabled={ocupado}
                        className="ml-auto inline-flex items-center gap-1 text-muted-foreground hover:text-destructive disabled:opacity-50"
                      >
                        <Trash2 className="size-3" /> Remover
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
