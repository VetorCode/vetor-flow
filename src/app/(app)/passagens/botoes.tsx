"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { assumirPassagem, concluirPassagem } from "./actions";

export function BotoesPassagem({
  id,
  comResponsavel,
}: {
  id: string;
  comResponsavel: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!comResponsavel && (
        <FormAcao acao={assumirPassagem} className="flex">
          <input type="hidden" name="id" value={id} />
          <BotaoEnviar variante="outline">Assumir</BotaoEnviar>
        </FormAcao>
      )}
      <FormAcao acao={concluirPassagem} className="flex">
        <input type="hidden" name="id" value={id} />
        <BotaoEnviar>Concluir</BotaoEnviar>
      </FormAcao>
    </div>
  );
}
