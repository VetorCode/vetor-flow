"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

/**
 * Popup que mora na URL (?tarefa=…): abre ao entrar, fecha com Esc, clique fora ou X e volta
 * para o endereço sem o parâmetro. Quem fecha outro popup por cima (visualizador) não o afeta.
 */
export function ModalRota({
  voltar,
  titulo,
  children,
}: {
  voltar: string;
  titulo: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const saindo = useRef(false);

  useEffect(() => {
    const d = dialogo.current;
    saindo.current = false;
    if (d && !d.open) d.showModal();
    return () => {
      saindo.current = true;
      if (d?.open) d.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-label={titulo}
      onClose={() => {
        if (!saindo.current) router.replace(voltar, { scroll: false });
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto h-[min(94vh,980px)] w-[min(97vw,1180px)] overflow-hidden rounded-xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/50"
    >
      <div className="relative flex size-full flex-col">
        <button
          type="button"
          onClick={() => dialogo.current?.close()}
          aria-label="Fechar"
          className="absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
