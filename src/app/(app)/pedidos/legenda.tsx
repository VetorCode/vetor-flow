import { FileText } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { salvarLegendaPeca } from "./actions";

/** Legenda do post (equipe): é o texto que o cliente vê na prévia "como postado". */
export function LegendaDaPeca({
  pedidoId,
  pecaId,
  legenda,
}: {
  pedidoId: string;
  pecaId: string;
  legenda: string | null;
}) {
  return (
    <details className="relative">
      <summary
        title="Legenda do post (aparece na prévia do cliente)"
        className="flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-xs font-medium hover:bg-muted"
      >
        <FileText className="size-3.5" />
        Legenda{legenda ? "" : " (falta)"}
      </summary>
      <FormAcao
        acao={salvarLegendaPeca}
        className="absolute right-0 z-10 mt-1 flex w-96 max-w-[90vw] flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg"
      >
        <input type="hidden" name="pedido_id" value={pedidoId} />
        <input type="hidden" name="id" value={pecaId} />
        <label htmlFor={`legenda-${pecaId}`} className="text-xs font-medium">
          Legenda do post
        </label>
        <textarea
          id={`legenda-${pecaId}`}
          name="legenda"
          rows={7}
          maxLength={2200}
          defaultValue={legenda ?? ""}
          className="rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <p className="text-xs text-muted-foreground">
          O cliente vê este texto na prévia de como a postagem vai ficar, ao
          aprovar. Até 2.200 letras.
        </p>
        <BotaoEnviar variante="outline" className="h-8 self-end">
          Salvar legenda
        </BotaoEnviar>
      </FormAcao>
    </details>
  );
}
