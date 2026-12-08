import { CornerUpLeft } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { devolverTarefa } from "./actions";

/** Botão que abre a caixa de motivo e devolve a peça para a etapa de trabalho anterior. */
export function Devolver({ pedidoId, tarefaId, peca }: { pedidoId: string; tarefaId: string; peca: string }) {
  return (
    <details className="relative">
      <summary
        title="Devolver para a etapa anterior"
        aria-label={`Devolver ${peca} para a etapa anterior`}
        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <CornerUpLeft className="size-4" />
      </summary>
      <FormAcao
        acao={devolverTarefa}
        limparAoSalvar
        className="absolute right-0 z-10 mt-1 flex w-72 flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg"
      >
        <input type="hidden" name="pedido_id" value={pedidoId} />
        <input type="hidden" name="id" value={tarefaId} />
        <label htmlFor={`dev-${tarefaId}`} className="text-xs font-medium">
          O que precisa mudar?
        </label>
        <textarea
          id={`dev-${tarefaId}`}
          name="motivo"
          rows={3}
          required
          minLength={3}
          maxLength={500}
          className="rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <BotaoEnviar variante="outline" className="h-8 self-end">
          Devolver
        </BotaoEnviar>
      </FormAcao>
    </details>
  );
}
