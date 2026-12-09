"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoAcao } from "@/lib/erros-banco";
import { seletor } from "@/lib/estilos";
import { convidar } from "../actions";
import { CopiarLink } from "./copiar-link";

type Cargo = {
  id: string;
  nome: string;
  tipo: "equipe" | "cliente";
  chave: string | null;
};

const PERMISSOES_CLIENTE = [
  ["pode_solicitar", "Pode fazer pedidos", true],
  ["pode_comentar", "Pode comentar", true],
  ["pode_aprovar", "Pode aprovar peças", true],
  ["pode_ver_contrato", "Vê contrato e franquia", false],
  ["pode_ver_resultados", "Vê resultados", false],
] as const;

export function ConviteForm({
  cargos,
  clientes,
  souDono,
}: {
  cargos: Cargo[];
  clientes: { id: string; nome: string }[];
  souDono: boolean;
}) {
  const disponiveis = cargos.filter(
    (c) =>
      (c.chave !== "dono" || souDono) &&
      (c.tipo === "equipe" || clientes.length),
  );
  const [cargoId, setCargoId] = useState(
    disponiveis.find((c) => c.tipo === "equipe" && c.chave !== "dono")?.id ??
      "",
  );
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    convidar,
    {},
  );
  const ehCliente = cargos.find((c) => c.id === cargoId)?.tipo === "cliente";

  return (
    <div className="flex flex-col gap-4">
      <form
        action={acao}
        className="grid gap-4 sm:grid-cols-[1fr_220px_auto] sm:items-end"
        key={estado.link}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="convite-email">E-mail da pessoa</Label>
          <Input
            id="convite-email"
            name="email"
            type="email"
            required
            placeholder="nome@empresa.com.br"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="convite-cargo">Cargo</Label>
          <select
            id="convite-cargo"
            name="cargo_id"
            value={cargoId}
            onChange={(e) => setCargoId(e.target.value)}
            className={seletor}
          >
            <optgroup label="Equipe">
              {disponiveis
                .filter((c) => c.tipo === "equipe")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </optgroup>
            {clientes.length > 0 && (
              <optgroup label="Cliente">
                {disponiveis
                  .filter((c) => c.tipo === "cliente")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </optgroup>
            )}
          </select>
        </div>
        <Button type="submit" disabled={enviando}>
          {enviando ? "Criando…" : "Criar convite"}
        </Button>

        {ehCliente && (
          <fieldset className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:col-span-3 sm:grid-cols-[220px_1fr]">
            <legend className="px-1 text-sm font-semibold">
              Acesso do cliente
            </legend>
            <div className="flex flex-col gap-2">
              <Label htmlFor="convite-cliente">Cliente</Label>
              <select
                id="convite-cliente"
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
            <div className="flex flex-wrap gap-x-5 gap-y-2 self-end pb-2">
              {PERMISSOES_CLIENTE.map(([nome, rotulo, padrao]) => (
                <label key={nome} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={nome}
                    defaultChecked={padrao}
                    className="size-4 accent-[var(--primary)]"
                  />
                  {rotulo}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form>

      {!clientes.length && (
        <p className="text-xs text-muted-foreground">
          Convites para contatos de cliente aparecem aqui quando houver clientes
          cadastrados.
        </p>
      )}
      {estado.erro && (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      {estado.link && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-accent p-4"
        >
          <p className="text-sm font-medium text-accent-foreground">
            {estado.ok}
          </p>
          <CopiarLink link={estado.link} />
          <p className="text-xs text-accent-foreground/80">
            A pessoa abre o link, entra ou cria a conta com esse mesmo e-mail e
            aceita. O link vale 7 dias.
          </p>
        </div>
      )}
    </div>
  );
}
