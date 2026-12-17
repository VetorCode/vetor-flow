"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { definirAparecerOnline } from "./actions";

/** A pessoa escolhe se os colegas veem quando ela está online. */
export function AparecerOnline({ aparecer }: { aparecer: boolean }) {
  return (
    <FormAcao
      acao={definirAparecerOnline}
      mostrarOk
      className="flex flex-wrap items-center gap-3"
    >
      <input type="hidden" name="aparecer" value={aparecer ? "nao" : "sim"} />
      <p className="text-sm text-muted-foreground">
        {aparecer
          ? "Seus colegas veem quando você está online."
          : "Você aparece como off-line para seus colegas."}
      </p>
      <BotaoEnviar variante="outline">
        {aparecer ? "Aparecer como off-line" : "Voltar a aparecer online"}
      </BotaoEnviar>
    </FormAcao>
  );
}
