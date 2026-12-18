"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { ORIGENS_LEAD, ROTULO_ORIGEM_LEAD } from "@/lib/leads";
import type { LeadLinha } from "./dados";

const campo = "flex flex-col gap-1 text-sm font-medium";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";
const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** Origem do lead; quando é indicação, pede quem indicou e se foi combinada comissão. */
export function CampoOrigem({ lead }: { lead?: LeadLinha }) {
  const [origem, setOrigem] = useState(lead?.origem ?? "indicacao");
  const indicacao = origem === "indicacao";
  return (
    <>
      <label className={campo}>
        Origem
        <select
          name="origem"
          className={seletor}
          value={origem}
          onChange={(e) => setOrigem(e.target.value)}
        >
          {ORIGENS_LEAD.map((o) => (
            <option key={o} value={o}>
              {ROTULO_ORIGEM_LEAD[o]}
            </option>
          ))}
        </select>
      </label>
      {indicacao && (
        <fieldset className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 md:col-span-2 md:grid-cols-2">
          <legend className="px-1 text-sm font-semibold text-amber-900">
            Quem indicou
          </legend>
          <label className={campo}>
            Nome de quem indicou
            <Input
              name="indicado_por_nome"
              defaultValue={lead?.indicado_por_nome ?? ""}
              maxLength={120}
              required
            />
          </label>
          <label className={campo}>
            Telefone de quem indicou
            <Input
              name="indicado_por_telefone"
              defaultValue={lead?.indicado_por_telefone ?? ""}
              maxLength={30}
              placeholder="(66) 99999-0000"
              required
            />
          </label>
          <label className={`${campo} md:col-span-2`}>
            Foi combinada comissão com quem indicou?
            <textarea
              name="indicacao_comissao"
              className={area}
              defaultValue={lead?.indicacao_comissao ?? ""}
              maxLength={500}
              placeholder='Ex.: "sem comissão", ou "10% do 1º mês, combinado por WhatsApp"'
              required
            />
          </label>
        </fieldset>
      )}
    </>
  );
}
