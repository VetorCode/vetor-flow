import { Download, ExternalLink, Trash2 } from "lucide-react";
import { FormAcao } from "@/components/form-acao";
import { dataBr } from "@/lib/contratos";
import { tituloDoLink, type Referencia } from "@/lib/referencias";
import { tamanhoLegivel } from "@/lib/versoes";
import { removerReferencia } from "./actions";
import { AdicionarReferencia } from "./adicionar-referencia";

/** Lista de referências (links e arquivos) com quem pode adicionar e remover. */
export function PainelReferencias({
  pedidoId,
  pecaId = null,
  itens,
  podeAdicionar,
  titulo = "Referências",
  vazio = "Nenhuma referência anexada.",
}: {
  pedidoId: string;
  pecaId?: string | null;
  itens: Referencia[];
  podeAdicionar: boolean;
  titulo?: string;
  vazio?: string;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{titulo}</h3>
      {itens.length > 0 ? (
        <ul className="mb-3 flex flex-col gap-1.5">
          {itens.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
            >
              {r.tipo === "link" ? (
                <a
                  href={r.url ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-primary hover:underline"
                >
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span className="truncate">{r.titulo}</span>
                  {r.url && r.titulo !== tituloDoLink(r.url) && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {tituloDoLink(r.url)}
                    </span>
                  )}
                </a>
              ) : (
                <a
                  href={`/pedidos/${pedidoId}/referencias/${r.id}`}
                  className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-primary hover:underline"
                >
                  <Download className="size-3.5 shrink-0" />
                  <span className="truncate">{r.titulo}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {tamanhoLegivel(r.tamanho)}
                  </span>
                </a>
              )}
              <span className="shrink-0 text-xs text-muted-foreground">
                {dataBr(r.criado_em.slice(0, 10))}
              </span>
              {podeAdicionar && (
                <FormAcao acao={removerReferencia}>
                  <input type="hidden" name="pedido_id" value={pedidoId} />
                  <input type="hidden" name="id" value={r.id} />
                  <button
                    type="submit"
                    aria-label={`Remover ${r.titulo}`}
                    title="Remover referência"
                    className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </FormAcao>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">{vazio}</p>
      )}
      {podeAdicionar && (
        <AdicionarReferencia pedidoId={pedidoId} pecaId={pecaId} />
      )}
    </div>
  );
}
