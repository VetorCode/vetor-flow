"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { cancelarReuniao, concluirReuniao } from "./actions";

export function BotoesReuniao({
  id,
  emSerie,
}: {
  id: string;
  emSerie: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FormAcao acao={concluirReuniao} className="flex">
        <input type="hidden" name="id" value={id} />
        <BotaoEnviar variante="outline">Realizada</BotaoEnviar>
      </FormAcao>
      <FormAcao acao={cancelarReuniao} className="flex">
        <input type="hidden" name="id" value={id} />
        <BotaoEnviar variante="ghost">Cancelar</BotaoEnviar>
      </FormAcao>
      {emSerie && (
        <FormAcao acao={cancelarReuniao} className="flex">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="serie" value="1" />
          <BotaoEnviar variante="ghost">
            Cancelar esta e as próximas
          </BotaoEnviar>
        </FormAcao>
      )}
    </div>
  );
}
