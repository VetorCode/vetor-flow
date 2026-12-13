"use client";

import { useActionState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoAcao } from "@/lib/erros-banco";
import { pedirDiaria } from "./actions";

const areaDeTexto =
  "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";
const seletor = "h-10 rounded-md border border-input bg-card px-3 text-sm";

/** Pedido de diária (cliente no portal ou atendimento): data, período, local e o que será filmado. */
export function FormularioDiaria({
  clientes,
  hoje,
}: {
  clientes: { id: string; nome: string }[];
  hoje: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    pedirDiaria,
    {},
  );

  return (
    <form
      action={acao}
      className="flex max-w-xl flex-col gap-4 rounded-xl border bg-card p-6"
      noValidate
    >
      {clientes.length > 1 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="cliente_id">Para qual cliente?</Label>
          <select
            id="cliente_id"
            name="cliente_id"
            required
            className={seletor}
          >
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="cliente_id" value={clientes[0]?.id ?? ""} />
      )}
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="data">Data</Label>
          <Input
            id="data"
            name="data"
            type="date"
            min={hoje}
            required
            className="w-44"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="periodo">Período</Label>
          <select
            id="periodo"
            name="periodo"
            defaultValue="dia_inteiro"
            className={seletor}
          >
            <option value="dia_inteiro">Dia inteiro</option>
            <option value="manha">Manhã</option>
            <option value="tarde">Tarde</option>
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="local">Local da filmagem</Label>
        <Input
          id="local"
          name="local"
          required
          maxLength={200}
          placeholder="Ex.: Fazenda Boa Vista, Sorriso-MT"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="descricao">O que será filmado?</Label>
        <textarea
          id="descricao"
          name="descricao"
          required
          maxLength={1000}
          className={areaDeTexto}
          placeholder="Ex.: colheita da soja, entrevistas com o gerente e imagens de drone."
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="cobertura">
          Se o contrato não tiver diária disponível nessa data
        </Label>
        <select
          id="cobertura"
          name="cobertura"
          defaultValue="adicional"
          className={seletor}
        >
          <option value="adicional">Contratar diária adicional</option>
          <option value="direto">Contratar direto, só esta diária</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Se houver diária no contrato, ela é usada primeiro. Nos outros casos,
          a agência confirma o valor com você.
        </p>
      </div>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado.ok && <Mensagem tipo="aviso">{estado.ok}</Mensagem>}
      <Button type="submit" disabled={enviando} className="w-fit">
        {enviando ? "Enviando…" : "Pedir diária"}
      </Button>
    </form>
  );
}
