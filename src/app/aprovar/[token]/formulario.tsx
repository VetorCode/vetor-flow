"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { decidirPorLink, type EstadoLink } from "./actions";

export function FormularioDeAprovacao({
  token,
  versaoId,
}: {
  token: string;
  versaoId: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoLink, FormData>(
    decidirPorLink,
    {},
  );
  if (estado.feito)
    return (
      <p
        role="status"
        className="rounded-md bg-accent px-3 py-3 text-sm text-accent-foreground"
      >
        {estado.feito === "aprovar"
          ? "Obrigado! A peça foi aprovada e a agência já foi avisada."
          : "Recebemos o seu pedido de ajuste. A agência já foi avisada."}
      </p>
    );
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="versao" value={versaoId} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        Seu nome
        <input
          name="nome"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Comentário (obrigatório para pedir ajuste)
        <textarea
          name="comentario"
          rows={3}
          maxLength={1000}
          className="rounded-md border border-input bg-card px-3 py-2 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
      </label>
      {estado.erro && (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="decisao"
          value="aprovar"
          disabled={enviando}
        >
          Aprovar
        </Button>
        <Button
          type="submit"
          name="decisao"
          value="ajuste"
          variant="outline"
          disabled={enviando}
        >
          Pedir ajuste
        </Button>
      </div>
    </form>
  );
}
