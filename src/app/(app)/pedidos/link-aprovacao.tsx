"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  gerarLinkAprovacao,
  revogarLinksAprovacao,
  type EstadoLinkAprovacao,
} from "./actions";

/** Gera o link para o cliente aprovar sem login e deixa copiar. Cada clique cria um link novo (válido por 30 dias). */
export function LinkAprovacao({ pecaId }: { pecaId: string }) {
  const [gerado, gerar, gerando] = useActionState<
    EstadoLinkAprovacao,
    FormData
  >(gerarLinkAprovacao, {});
  const [revogado, revogar, revogando] = useActionState<
    EstadoLinkAprovacao,
    FormData
  >(revogarLinksAprovacao, {});
  const [copiado, setCopiado] = useState(false);

  async function copiar(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem permissão para copiar: o link continua visível para copiar à mão */
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-md bg-muted/50 px-3 py-2">
      <p className="text-xs text-muted-foreground">
        Mande para o cliente aprovar pelo celular, sem login. O link vale por 30
        dias.
      </p>
      <div className="flex flex-wrap gap-2">
        <form action={gerar}>
          <input type="hidden" name="peca_id" value={pecaId} />
          <Button type="submit" size="sm" variant="outline" disabled={gerando}>
            {gerando ? "Gerando…" : "Gerar link de aprovação"}
          </Button>
        </form>
        <form action={revogar}>
          <input type="hidden" name="peca_id" value={pecaId} />
          <Button type="submit" size="sm" variant="ghost" disabled={revogando}>
            Cancelar links desta peça
          </Button>
        </form>
      </div>
      {gerado.erro && (
        <p role="alert" className="text-xs text-destructive">
          {gerado.erro}
        </p>
      )}
      {revogado.erro && (
        <p role="alert" className="text-xs text-destructive">
          {revogado.erro}
        </p>
      )}
      {revogado.revogados && !gerado.link && (
        <p role="status" className="text-xs">
          Links cancelados.
        </p>
      )}
      {gerado.link && (
        <div className="flex flex-col gap-1">
          <input
            readOnly
            value={gerado.link}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link de aprovação"
            className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs"
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => copiar(gerado.link!)}
            >
              {copiado ? "Copiado!" : "Copiar link"}
            </Button>
            <span className="text-xs text-muted-foreground">
              Este link só aparece agora; guarde ou gere outro depois.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
