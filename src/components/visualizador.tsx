/* eslint-disable @next/next/no-img-element -- links assinados do Storage; o otimizador do Next não se aplica */
"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileText,
  Play,
  X,
} from "lucide-react";
import { extensao, iniciais, type ItemArquivo } from "@/lib/arquivos";
import { cn } from "@/lib/utils";

function Miniatura({ item, grande }: { item: ItemArquivo; grande: boolean }) {
  const base = cn(
    "flex w-full items-center justify-center overflow-hidden rounded-lg bg-muted",
    grande ? "min-h-48 max-h-[26rem]" : "h-36",
  );
  if (item.tipo === "imagem" && item.url) {
    return (
      <img
        src={item.url}
        alt={item.nome}
        loading="lazy"
        className={cn(base, "object-contain")}
      />
    );
  }
  if (item.tipo === "video" && item.url) {
    return (
      <div className={cn(base, "relative bg-black")}>
        <video
          src={`${item.url}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          className="size-full max-h-[26rem] object-contain"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-black/60 text-white">
            <Play className="size-5" />
          </span>
        </span>
      </div>
    );
  }
  const Icone = item.tipo === "pdf" ? FileText : File;
  return (
    <div className={cn(base, "flex-col gap-1.5 text-muted-foreground")}>
      <Icone className="size-9" />
      <span className="text-xs font-semibold uppercase">
        {item.tipo === "pdf" ? "PDF" : extensao(item.nome) || "arquivo"}
      </span>
    </div>
  );
}

/** Grade de miniaturas; clicar abre o visualizador em popup, com setas para os outros arquivos. */
export function GradeMiniaturas({
  itens,
  grande = false,
  className,
}: {
  itens: ItemArquivo[];
  grande?: boolean;
  className?: string;
}) {
  const [aberto, setAberto] = useState<number | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (aberto !== null && !d.open) d.showModal();
    if (aberto === null && d.open) d.close();
  }, [aberto]);

  const atual = aberto !== null ? itens[aberto] : null;
  const ir = (passo: number) =>
    setAberto((i) =>
      i === null ? i : (i + passo + itens.length) % itens.length,
    );

  if (!itens.length) return null;
  return (
    <>
      <ul
        className={cn(
          "grid gap-3",
          grande ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3",
          className,
        )}
      >
        {itens.map((item, i) => (
          <li key={item.id} className="min-w-0 rounded-xl border bg-card p-2">
            <button
              type="button"
              onClick={() => setAberto(i)}
              aria-label={`Ver ${item.nome}`}
              className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Miniatura item={item} grande={grande} />
            </button>
            <div className="mt-2 flex items-center gap-2 px-0.5">
              <span
                className="min-w-0 flex-1 truncate text-xs font-semibold"
                title={item.nome}
              >
                {item.nome}
              </span>
              {item.selo && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                    item.selo.classe,
                  )}
                >
                  {item.selo.texto}
                </span>
              )}
              {item.autor && (
                <span
                  title={`Enviado por ${item.autor}`}
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[9px] font-bold text-primary"
                >
                  {iniciais(item.autor)}
                </span>
              )}
            </div>
            {item.detalhe && (
              <div className="truncate px-0.5 text-[11px] text-muted-foreground">
                {item.detalhe}
              </div>
            )}
            {item.extra && <div className="px-0.5 pt-0.5">{item.extra}</div>}
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogo}
        aria-label={atual ? `Visualizando ${atual.nome}` : "Visualizador"}
        onClose={() => setAberto(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setAberto(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") ir(1);
          if (e.key === "ArrowLeft") ir(-1);
        }}
        className="m-auto h-[min(92vh,900px)] w-[min(96vw,1200px)] overflow-hidden rounded-xl border-0 bg-neutral-950 p-0 text-white backdrop:bg-black/80"
      >
        {atual && (
          <div className="flex size-full flex-col">
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">
                  {atual.nome}
                </div>
                <div className="truncate text-xs text-white/60">
                  {[
                    itens.length > 1 &&
                      `${(aberto ?? 0) + 1} de ${itens.length}`,
                    atual.detalhe,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <a
                href={atual.baixar}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/10 px-3 text-sm hover:bg-white/20"
              >
                <Download className="size-4" /> Baixar
              </a>
              <button
                type="button"
                onClick={() => setAberto(null)}
                aria-label="Fechar visualizador"
                className="flex size-8 items-center justify-center rounded-md bg-white/10 hover:bg-white/20"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 pb-4">
              {atual.tipo === "imagem" && atual.url && (
                <img
                  src={atual.url}
                  alt={atual.nome}
                  className="max-h-full max-w-full object-contain"
                />
              )}
              {atual.tipo === "video" && atual.url && (
                <video
                  key={atual.id}
                  src={atual.url}
                  controls
                  autoPlay
                  className="max-h-full max-w-full"
                />
              )}
              {atual.tipo === "pdf" && atual.url && (
                <iframe
                  key={atual.id}
                  src={atual.url}
                  title={atual.nome}
                  className="size-full rounded-md bg-white"
                />
              )}
              {(atual.tipo === "outro" || !atual.url) && (
                <div className="flex flex-col items-center gap-3 text-center text-white/70">
                  <File className="size-14" />
                  <p className="text-sm">
                    Este tipo de arquivo não tem pré-visualização.
                  </p>
                  <a
                    href={atual.baixar}
                    className="rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:bg-white/90"
                  >
                    Baixar {atual.nome}
                  </a>
                </div>
              )}
              {itens.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => ir(-1)}
                    aria-label="Arquivo anterior"
                    className="absolute left-2 flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => ir(1)}
                    aria-label="Próximo arquivo"
                    className="absolute right-2 flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
