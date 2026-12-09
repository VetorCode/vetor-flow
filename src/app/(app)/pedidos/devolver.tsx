import { CornerUpLeft } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { devolverTarefa } from "./actions";

/** Botão que abre a caixa de motivo e devolve a peça para a etapa de trabalho anterior. */
export function Devolver({
  pedidoId,
  tarefaId,
  peca,
  rotulo = false,
}: {
  pedidoId: string;
  tarefaId: string;
  peca: string;
  rotulo?: boolean;
}) {
  return (
    <details className="relative">
      <summary
        title="Devolver para a etapa anterior"
        aria-label={`Devolver ${peca} para a etapa anterior`}
        className={
          rotulo
            ? "flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-md border px-4 text-sm font-medium hover:bg-muted"
            : "flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        }
      >
        <CornerUpLeft className="size-4" />
        {rotulo && "Devolver"}
      </summary>
      <FormAcao
        acao={devolverTarefa}
        limparAoSalvar
        className={`absolute z-10 mt-1 ${rotulo ? "left-0" : "right-0"} flex w-72 flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg`}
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
