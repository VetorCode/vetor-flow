"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { TipoReuniao } from "@/lib/reunioes";
import { FormReuniao } from "./form-reuniao";

type Opcao = { id: string; nome: string };

/** Botão "Nova reunião" + janela com o formulário. Abre sozinha quando vem de um lead. */
export function NovaReuniao(props: {
  tipos: TipoReuniao[];
  leads: Opcao[];
  clientes: Opcao[];
  membros: Opcao[];
  leadInicial?: string;
  abrirAoCarregar?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { abrirAoCarregar } = props;
  useEffect(() => {
    if (abrirAoCarregar) ref.current?.showModal();
  }, [abrirAoCarregar]);
  return (
    <>
      <Button onClick={() => ref.current?.showModal()}>Nova reunião</Button>
      <dialog
        ref={ref}
        className="m-auto w-[min(48rem,calc(100vw-2rem))] rounded-xl border bg-card p-0 text-foreground backdrop:bg-black/40"
      >
        <div className="flex max-h-[85vh] flex-col gap-3 overflow-y-auto p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Nova reunião</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => ref.current?.close()}
            >
              Fechar
            </Button>
          </div>
          <FormReuniao {...props} aoConcluir={() => ref.current?.close()} />
        </div>
      </dialog>
    </>
  );
}
