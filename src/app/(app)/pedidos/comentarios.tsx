import { FileText, Trash2 } from "lucide-react";
import { FormAcao } from "@/components/form-acao";
import { dataHoraBr } from "@/lib/arquivos";
import { removerComentario } from "./actions";
import { FormularioComentario } from "./formulario-comentario";
import { TextoComMencoes, type Mencionavel } from "./caixa-comentario";

export type ComentarioItem = {
  id: string;
  texto: string;
  criado_em: string;
  autor: string;
  /** Título da etapa a que o comentário se refere, se houver. */
  etapa: string | null;
  podeRemover: boolean;
  /** O cliente enxerga este comentário (ele foi marcado) ou foi ele quem escreveu. */
  visivelCliente?: boolean;
  doCliente?: boolean;
  anexos?: { id: string; nome: string; url: string | null }[];
};

/** Conversa da peça (ao lado da etapa): o mais novo embaixo, perto do campo de escrever, como no ClickUp. */
export function Comentarios({
  pedidoId,
  pecaId,
  tarefaId,
  itens,
  podeComentar,
  equipe = [],
  nomesDestaque = [],
  euId,
}: {
  pedidoId: string;
  pecaId: string;
  tarefaId: string | null;
  itens: ComentarioItem[];
  podeComentar: boolean;
  /** Pessoas da equipe do cliente que podem ser marcadas com @. */
  equipe?: Mencionavel[];
  /** Nomes (equipe e contatos do cliente) cujas marcações "@" aparecem em destaque nos comentários. */
  nomesDestaque?: string[];
  /** Quem escreve: não aparece na lista de marcações. */
  euId?: string;
}) {
  const marcaveis = equipe.filter((p) => p.id !== euId);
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
              {(c.visivelCliente || c.doCliente) && (
                <div className="mb-1 text-[11px] font-medium text-sky-700">
                  {c.doCliente
                    ? "Resposta do cliente"
                    : "O cliente vê este comentário"}
                </div>
              )}
              {c.etapa && (
                <div className="mb-1 text-[11px] font-medium text-primary">
                  Etapa: {c.etapa}
                </div>
              )}
              <p className="whitespace-pre-wrap">
                <TextoComMencoes
                  texto={c.texto}
                  nomes={[...equipe.map((p) => p.nome), ...nomesDestaque]}
                />
              </p>
              {c.anexos && c.anexos.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {c.anexos.map((a) => (
                    <li key={a.id}>
                      <a
                        href={a.url ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs hover:bg-muted"
                      >
                        <FileText className="size-3" aria-hidden="true" />
                        <span className="max-w-44 truncate">{a.nome}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeComentar && (
        <FormularioComentario
          pecaId={pecaId}
          pedidoId={pedidoId}
          tarefaId={tarefaId}
          pessoas={marcaveis}
          placeholder="Escreva um comentário para a equipe…"
          ajuda={
            marcaveis.some((p) => p.cliente)
              ? "Digite @ para marcar alguém. Marcar o cliente mostra só este comentário a ele, que pode responder."
              : undefined
          }
        />
      )}
    </section>
  );
}
