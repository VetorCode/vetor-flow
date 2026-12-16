"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { decidirPlanejamento } from "../actions";

/** Aprovar o planejamento ou pedir ajustes (com a explicação do que mudar). */
export function DecidirPlanejamento({ id }: { id: string }) {
  const [pedindo, setPedindo] = useState(false);
  return (
    <FormAcao
      acao={decidirPlanejamento}
      mostrarOk
      className="mt-4 flex flex-col gap-2 border-t pt-4"
    >
      <input type="hidden" name="id" value={id} />
      {pedindo && (
        <>
          <label htmlFor={`aj-${id}`} className="text-xs text-muted-foreground">
            O que precisa mudar?
          </label>
          <textarea
            id={`aj-${id}`}
            name="comentario"
            rows={3}
            required
            maxLength={2000}
            className="rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {pedindo ? (
          <>
            <BotaoEnviar name="decisao" value="ajustes" className="h-9">
              Enviar pedido de ajustes
            </BotaoEnviar>
            <button
              type="button"
              onClick={() => setPedindo(false)}
              className="h-9 rounded-md px-3 text-sm text-muted-foreground hover:bg-muted"
            >
              Cancelar
            </button>
          </>
        ) : (
          <>
            <BotaoEnviar name="decisao" value="aprovar" className="h-9">
              Aprovar planejamento
            </BotaoEnviar>
            <button
              type="button"
              onClick={() => setPedindo(true)}
              className="h-9 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted"
            >
              Pedir ajustes
            </button>
          </>
        )}
      </div>
    </FormAcao>
  );
}
