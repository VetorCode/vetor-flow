"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { mudarIaReuniao, refazerAtaIa } from "./actions";

export function BotoesIa({
  id,
  situacao,
  agendada,
  temBot,
}: {
  id: string;
  situacao: string;
  agendada: boolean;
  temBot: boolean;
}) {
  const ligada = situacao !== "desligada";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {agendada && (
        <FormAcao
          acao={mudarIaReuniao}
          mostrarOk
          className="flex flex-wrap gap-2"
        >
          <input type="hidden" name="id" value={id} />
          <input
            type="hidden"
            name="liga"
            value={ligada && situacao !== "erro" ? "0" : "1"}
          />
          <BotaoEnviar variante="outline">
            {ligada && situacao !== "erro"
              ? "Desligar a IA"
              : "Ligar a IA nesta reunião"}
          </BotaoEnviar>
        </FormAcao>
      )}
      {temBot && (situacao === "erro" || situacao === "processando") && (
        <FormAcao
          acao={refazerAtaIa}
          mostrarOk
          className="flex flex-wrap gap-2"
        >
          <input type="hidden" name="id" value={id} />
          <BotaoEnviar variante="outline">
            Tentar gerar a ata de novo
          </BotaoEnviar>
        </FormAcao>
      )}
    </div>
  );
}
