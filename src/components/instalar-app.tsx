"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, SquarePlus } from "lucide-react";

const semAssinatura = () => () => {};

type EventoInstalar = Event & { prompt: () => Promise<void> };

/** Convida a instalar o Vetor Flow na tela inicial: botão direto no Android, passo a passo no iPhone. */
export function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const instalado = useSyncExternalStore(
    semAssinatura,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
  const ios = useSyncExternalStore(
    semAssinatura,
    () => /iphone|ipad|ipod/i.test(navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    const captura = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalar);
    };
    window.addEventListener("beforeinstallprompt", captura);
    return () => window.removeEventListener("beforeinstallprompt", captura);
  }, []);

  if (instalado) return null;

  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Download className="size-4" aria-hidden="true" /> Instalar o app no
        celular
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Fica um ícone na tela inicial e abre em tela cheia, como um aplicativo.
      </p>
      {evento ? (
        <button
          type="button"
          onClick={() => evento.prompt()}
          className="mt-3 h-11 w-full rounded-md bg-primary font-semibold text-primary-foreground active:opacity-90"
        >
          Instalar agora
        </button>
      ) : ios ? (
        <ol className="mt-3 space-y-2 text-sm">
          <li className="flex items-start gap-2">
            <Share className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Toque em <strong>Compartilhar</strong>, no meio da barra de baixo do
            Safari.
          </li>
          <li className="flex items-start gap-2">
            <SquarePlus className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Escolha <strong>Adicionar à Tela de Início</strong> e toque em{" "}
            <strong>Adicionar</strong>.
          </li>
        </ol>
      ) : (
        <p className="mt-3 text-sm">
          No Chrome, toque nos <strong>três pontos</strong> do canto de cima e
          escolha <strong>Instalar app</strong> (ou{" "}
          <strong>Adicionar à tela inicial</strong>).
        </p>
      )}
    </section>
  );
}
