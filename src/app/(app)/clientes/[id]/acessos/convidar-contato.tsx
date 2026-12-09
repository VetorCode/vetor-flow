"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EstadoAcao } from "@/lib/erros-banco";
import { PERMISSOES_CONTATO } from "@/lib/clientes";
import { CopiarLink } from "@/app/(app)/configuracoes/membros/copiar-link";
import { convidarContato } from "../../actions";

export function ConvidarContato({
  clienteId,
  sugestoes,
}: {
  clienteId: string;
  sugestoes: string[];
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    convidarContato,
    {},
  );
  return (
    <div className="flex flex-col gap-4">
      <form action={acao} key={estado.link} className="flex flex-col gap-4">
        <input type="hidden" name="cliente_id" value={clienteId} />
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-64 flex-1 flex-col gap-1.5">
            <label htmlFor="contato-email" className="text-sm font-medium">
              E-mail do contato
            </label>
            <Input
              id="contato-email"
              name="email"
              type="email"
              required
              list="sugestoes-contato"
              placeholder="nome@cliente.com.br"
            />
            <datalist id="sugestoes-contato">
              {sugestoes.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <Button type="submit" disabled={enviando}>
            {enviando ? "Enviando…" : "Convidar para o portal"}
          </Button>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-2 text-sm font-medium">
            O que essa pessoa pode fazer
          </legend>
          {PERMISSOES_CONTATO.map(([nome, rotulo, padrao]) => (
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
        </fieldset>
      </form>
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
        </div>
      )}
    </div>
  );
}
