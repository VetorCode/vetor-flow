"use client";

import { useActionState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoAcao } from "@/lib/erros-banco";
import { acionarEmergencia } from "./actions";

const areaDeTexto =
  "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function FormularioEmergencia({
  empresa,
  valor,
}: {
  empresa: { id: string; nome: string };
  /** Valor cobrado pela emergência, definido no contrato; nulo = sem cobrança. */
  valor: number | null;
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    acionarEmergencia,
    {},
  );

  if (estado.ok) return <Mensagem tipo="aviso">{estado.ok}</Mensagem>;

  return (
    <form
      action={acao}
      className="flex max-w-xl flex-col gap-4 rounded-xl border border-red-200 bg-card p-6"
      noValidate
    >
      <input type="hidden" name="cliente_id" value={empresa.id} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="motivo">
          O que está acontecendo em {empresa.nome}?
        </Label>
        <textarea
          id="motivo"
          name="motivo"
          required
          maxLength={1000}
          className={areaDeTexto}
          placeholder="Ex.: o anúncio saiu com o preço errado e está no ar agora."
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="telefone">
          Telefone para a agência ligar (opcional)
        </Label>
        <Input
          id="telefone"
          name="telefone"
          type="tel"
          maxLength={30}
          className="w-56"
          placeholder="(00) 00000-0000"
        />
      </div>
      <label className="flex items-start gap-2 rounded-md bg-red-50 p-3 text-sm text-red-900">
        <input
          type="checkbox"
          name="ciente"
          className="mt-0.5 size-4 shrink-0"
        />
        <span>
          Entendo que a emergência é só para algo urgente que não pode esperar o
          fluxo normal de pedidos.{" "}
          {valor !== null
            ? `Esta emergência é cobrada: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor)}, conforme o contrato.`
            : "Pelo seu contrato, ela não tem cobrança."}
        </span>
      </label>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Button
        type="submit"
        variant="destructive"
        disabled={enviando}
        className="w-fit"
      >
        {enviando ? "Enviando…" : "Acionar emergência"}
      </Button>
    </form>
  );
}
