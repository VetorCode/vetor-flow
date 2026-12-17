"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { seletor } from "@/lib/estilos";
import { definirGestor } from "../actions";

export function EscolherGestor({
  membroId,
  gestorId,
  opcoes,
}: {
  membroId: string;
  gestorId: string | null;
  opcoes: { id: string; nome: string }[];
}) {
  return (
    <FormAcao
      acao={definirGestor}
      mostrarOk
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="membro" value={membroId} />
      <label className="sr-only" htmlFor="gestor">
        Gestor direto
      </label>
      <select
        id="gestor"
        name="gestor"
        defaultValue={gestorId ?? ""}
        className={seletor}
      >
        <option value="">Sem gestor</option>
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
      <BotaoEnviar>Salvar</BotaoEnviar>
    </FormAcao>
  );
}
