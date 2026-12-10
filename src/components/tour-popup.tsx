"use client";

import { useEffect, useRef } from "react";
import { Compass } from "lucide-react";
import { responderTour } from "@/app/(app)/primeiros-passos/actions";

/** Pergunta ao dono, uma vez, se quer um tour pelo sistema. Só fecha com uma das duas respostas. */
export function TourPopup({
  nome,
  agencia,
}: {
  nome: string;
  agencia: string;
}) {
  const caixa = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = caixa.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={caixa}
      aria-labelledby="tour-titulo"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <form action={responderTour} className="flex flex-col gap-5 p-6 sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Compass className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 id="tour-titulo" className="text-xl font-bold tracking-tight">
            {nome}, quer um tour rápido?
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            A agência {agencia} está criada. Em poucos passos mostramos onde
            fica cada função e por onde é melhor começar: identidade, serviços,
            equipe, primeiro cliente, contrato e primeiro pedido.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="submit"
            name="resposta"
            value="depois"
            className="h-10 rounded-lg border px-4 text-sm font-medium hover:bg-muted"
          >
            Agora não
          </button>
          <button
            type="submit"
            name="resposta"
            value="fazer"
            className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Fazer o tour
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Se preferir deixar para depois, o tour fica sempre na Central de
          ajuda.
        </p>
      </form>
    </dialog>
  );
}
