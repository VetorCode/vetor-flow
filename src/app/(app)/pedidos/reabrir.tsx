import { RotateCcw } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { reabrirPeca } from "./actions";

/**
 * Botão da gestão e do atendimento para desfazer a aprovação do cliente: escolhe a etapa de
 * trabalho para onde a peça volta e explica o que precisa mudar.
 */
export function ReabrirPeca({
  pedidoId,
  pecaId,
  peca,
  etapas,
}: {
  pedidoId: string;
  pecaId: string;
  peca: string;
  etapas: { id: string; titulo: string }[];
}) {
  return (
    <details className="relative">
      <summary
        title="Reabrir peça: voltar para uma etapa de trabalho"
        aria-label={`Reabrir ${peca}`}
        className="flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-xs font-medium hover:bg-muted"
      >
        <RotateCcw className="size-3.5" />
        Reabrir peça
      </summary>
      <FormAcao
        acao={reabrirPeca}
        limparAoSalvar
        className="absolute right-0 z-10 mt-1 flex w-80 flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg"
      >
        <input type="hidden" name="pedido_id" value={pedidoId} />
        <input type="hidden" name="id" value={pecaId} />
        <label
          htmlFor={`reabrir-etapa-${pecaId}`}
          className="text-xs font-medium"
        >
          Voltar para qual etapa?
        </label>
        <select
          id={`reabrir-etapa-${pecaId}`}
          name="etapa"
          required
          defaultValue={etapas.length ? etapas[etapas.length - 1].id : ""}
          className="h-9 rounded-md border border-input bg-card px-2 text-sm"
        >
          {etapas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.titulo}
            </option>
          ))}
        </select>
        <label
          htmlFor={`reabrir-motivo-${pecaId}`}
          className="text-xs font-medium"
        >
          O que precisa mudar?
        </label>
        <textarea
          id={`reabrir-motivo-${pecaId}`}
          name="motivo"
          rows={3}
          required
          minLength={3}
          maxLength={500}
          className="rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <p className="text-xs text-muted-foreground">
          A versão aprovada deixa de valer e as etapas seguintes voltam a
          aguardar. Não conta como ajuste do cliente.
        </p>
        <BotaoEnviar variante="outline" className="h-8 self-end">
          Reabrir
        </BotaoEnviar>
      </FormAcao>
    </details>
  );
}
