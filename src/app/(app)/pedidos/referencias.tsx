import { ExternalLink, Trash2 } from "lucide-react";
import { FormAcao } from "@/components/form-acao";
import { GradeMiniaturas } from "@/components/visualizador";
import { tipoDeArquivo, type ItemArquivo } from "@/lib/arquivos";
import { dataBr } from "@/lib/contratos";
import { Recolhivel } from "@/components/recolhivel";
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
  recolhido = false,
  vazio = "Nenhuma referência anexada.",
  urls,
}: {
  pedidoId: string;
  pecaId?: string | null;
  itens: Referencia[];
  podeAdicionar: boolean;
  titulo?: string;
  /** Abre fechado, com botão Expandir (para listas grandes). */
  recolhido?: boolean;
  vazio?: string;
  /** Links assinados dos arquivos (pelo caminho), para as miniaturas. */
  urls: Map<string, string>;
}) {
  const links = itens.filter((r) => r.tipo === "link");
  const arquivos: ItemArquivo[] = itens
    .filter((r) => r.tipo === "arquivo")
    .map((r) => ({
      id: r.id,
      nome: r.titulo,
      url: r.caminho ? (urls.get(r.caminho) ?? null) : null,
      baixar: `/pedidos/${pedidoId}/referencias/${r.id}`,
      tipo: tipoDeArquivo(r.tipo_mime, r.titulo),
      detalhe: [tamanhoLegivel(r.tamanho), dataBr(r.criado_em.slice(0, 10))]
        .filter(Boolean)
        .join(" · "),
      extra: podeAdicionar ? (
        <FormAcao acao={removerReferencia}>
          <input type="hidden" name="pedido_id" value={pedidoId} />
          <input type="hidden" name="id" value={r.id} />
          <button
            type="submit"
            className="text-[11px] text-muted-foreground hover:text-destructive hover:underline"
          >
            Remover
          </button>
        </FormAcao>
      ) : undefined,
    }));
  const conteudo = (
    <div>
      {!recolhido && <h3 className="mb-2 text-sm font-semibold">{titulo}</h3>}
      {itens.length > 0 ? (
        <div className="mb-3 flex flex-col gap-3">
          {arquivos.length > 0 && <GradeMiniaturas itens={arquivos} />}
          {links.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {links.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
                >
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
          )}
        </div>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">{vazio}</p>
      )}
      {podeAdicionar && (
        <AdicionarReferencia pedidoId={pedidoId} pecaId={pecaId} />
      )}
    </div>
  );
  if (!recolhido) return conteudo;
  const resumo =
    itens.length === 0
      ? vazio
      : [
          arquivos.length > 0 &&
            `${arquivos.length} ${arquivos.length === 1 ? "arquivo" : "arquivos"}`,
          links.length > 0 &&
            `${links.length} ${links.length === 1 ? "link" : "links"}`,
        ]
          .filter(Boolean)
          .join(" e ");
  return (
    <Recolhivel titulo={titulo} resumo={resumo}>
      {conteudo}
    </Recolhivel>
  );
}
