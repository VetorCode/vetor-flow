"use client";

import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Send,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export type MidiaDaPrevia = { url: string; tipo: "imagem" | "video" };

const LIMITE_LEGENDA = 125;

/**
 * Simulação de como a postagem vai aparecer no feed (só visual: nada é publicado). Mostra o perfil
 * do cliente, a arte (com setas quando é carrossel) e a legenda.
 */
export function PreviaComoPostado({
  perfil,
  plataforma,
  legenda,
  midias,
}: {
  perfil: string;
  plataforma: string | null;
  legenda: string | null;
  midias: MidiaDaPrevia[];
}) {
  const [i, setI] = useState(0);
  const [aberta, setAberta] = useState(false);
  if (!midias.length) return null;
  const atual = midias[Math.min(i, midias.length - 1)];
  const usuario = perfil
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");
  const longa = (legenda?.length ?? 0) > LIMITE_LEGENDA;

  return (
    <figure className="mx-auto flex w-full max-w-[380px] flex-col gap-2">
      <figcaption className="text-center text-xs text-muted-foreground">
        Prévia de como vai aparecer
        {plataforma ? ` no ${plataforma}` : " no feed"}. É só uma simulação:
        nada foi publicado.
      </figcaption>
      <div className="overflow-hidden rounded-xl border bg-white text-[13px] text-neutral-900 shadow-sm">
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span
            aria-hidden
            className="flex size-8 items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 text-xs font-bold text-white"
          >
            {perfil.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-semibold">{usuario || perfil}</div>
            {plataforma && (
              <div className="text-[11px] text-neutral-500">{plataforma}</div>
            )}
          </div>
          <span aria-hidden className="text-lg leading-none text-neutral-500">
            ···
          </span>
        </div>
        <div className="relative aspect-square bg-neutral-100">
          {atual.tipo === "video" ? (
            <video
              key={atual.url}
              src={atual.url}
              controls
              playsInline
              className="size-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={atual.url}
              alt={`Arte ${i + 1} de ${midias.length}`}
              className="size-full object-contain"
            />
          )}
          {midias.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Arte anterior"
                disabled={i === 0}
                onClick={() => setI((n) => Math.max(0, n - 1))}
                className="absolute top-1/2 left-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow disabled:hidden"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Próxima arte"
                disabled={i === midias.length - 1}
                onClick={() => setI((n) => Math.min(midias.length - 1, n + 1))}
                className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow disabled:hidden"
              >
                <ChevronRight className="size-4" />
              </button>
              <span className="absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                {i + 1}/{midias.length}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 px-3 pt-2.5">
          <Heart className="size-5" aria-hidden />
          <MessageCircle className="size-5" aria-hidden />
          <Send className="size-5" aria-hidden />
          {midias.length > 1 && (
            <span aria-hidden className="mx-auto flex items-center gap-1 pr-5">
              {midias.map((_, n) => (
                <span
                  key={n}
                  className={cn(
                    "size-1.5 rounded-full",
                    n === i ? "bg-sky-500" : "bg-neutral-300",
                  )}
                />
              ))}
            </span>
          )}
          <Bookmark className="ml-auto size-5" aria-hidden />
        </div>
        <div className="px-3 pt-1.5 pb-3">
          {legenda ? (
            <p className="break-words whitespace-pre-wrap">
              <span className="mr-1 font-semibold">{usuario || perfil}</span>
              {aberta || !longa
                ? legenda
                : `${legenda.slice(0, LIMITE_LEGENDA).trimEnd()}… `}
              {longa && !aberta && (
                <button
                  type="button"
                  onClick={() => setAberta(true)}
                  className="text-neutral-500"
                >
                  mais
                </button>
              )}
            </p>
          ) : (
            <p className="text-neutral-500 italic">
              A agência ainda não escreveu a legenda desta postagem.
            </p>
          )}
        </div>
      </div>
    </figure>
  );
}
