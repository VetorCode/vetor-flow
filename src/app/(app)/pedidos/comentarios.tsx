import { Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dataHoraBr } from "@/lib/arquivos";
import { comentar, removerComentario } from "./actions";

export type ComentarioItem = {
  id: string;
  texto: string;
  criado_em: string;
  autor: string;
  /** Título da etapa a que o comentário se refere, se houver. */
  etapa: string | null;
  podeRemover: boolean;
};

/** Conversa da peça (ao lado da etapa): o mais novo embaixo, perto do campo de escrever, como no ClickUp. */
export function Comentarios({
  pedidoId,
  pecaId,
  tarefaId,
  itens,
  podeComentar,
}: {
  pedidoId: string;
  pecaId: string;
  tarefaId: string | null;
  itens: ComentarioItem[];
  podeComentar: boolean;
}) {
  return (
    <section aria-label="Comentários" className="flex h-full min-h-0 flex-col">
      <h3 className="text-sm font-semibold">
        Comentários{itens.length > 0 && ` (${itens.length})`}
      </h3>
      {itens.length === 0 ? (
        <p className="flex-1 py-3 text-sm text-muted-foreground">
          Ainda não há comentários nesta peça.
        </p>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col-reverse gap-2.5 overflow-y-auto py-3">
          {itens.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border bg-card px-3 py-2.5 text-sm"
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                <strong className="text-foreground">{c.autor}</strong>
                <span>{dataHoraBr(c.criado_em)}</span>
                {c.podeRemover && (
                  <FormAcao acao={removerComentario} className="ml-auto">
                    <input type="hidden" name="pedido_id" value={pedidoId} />
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      type="submit"
                      aria-label="Remover comentário"
                      title="Remover comentário"
                      className="flex size-6 items-center justify-center rounded-md hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </FormAcao>
                )}
              </div>
              {c.etapa && (
                <div className="mb-1 text-[11px] font-medium text-primary">
                  Etapa: {c.etapa}
                </div>
              )}
              <p className="whitespace-pre-wrap">{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
      {podeComentar && (
        <FormAcao
          acao={comentar}
          limparAoSalvar
          className="flex flex-col gap-2 border-t pt-3"
        >
          <input type="hidden" name="pedido_id" value={pedidoId} />
          <input type="hidden" name="peca_id" value={pecaId} />
          {tarefaId && (
            <input type="hidden" name="tarefa_id" value={tarefaId} />
          )}
          <label htmlFor={`com-${pecaId}`} className="sr-only">
            Escreva um comentário
          </label>
          <textarea
            id={`com-${pecaId}`}
            name="texto"
            rows={3}
            required
            maxLength={4000}
            placeholder="Escreva um comentário para a equipe…"
            className="rounded-md border border-input bg-card px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
          />
          <BotaoEnviar className="h-8 self-end">Comentar</BotaoEnviar>
        </FormAcao>
      )}
    </section>
  );
}
