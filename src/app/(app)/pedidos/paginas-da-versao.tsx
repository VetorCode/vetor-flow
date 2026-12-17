import {
  AnotadorImagem,
  type AnotacaoArte,
} from "@/components/anotador-imagem";
import { GradeMiniaturas } from "@/components/visualizador";
import { tipoDeArquivo } from "@/lib/arquivos";

export type ArquivoExtra = {
  id: string;
  versao_id: string;
  ordem: number;
  nome: string;
  caminho: string;
  tamanho: number | null;
  tipo_mime: string | null;
};

/**
 * Todos os arquivos de uma versão, na ordem (carrossel, sequência de stories). Imagens ganham o
 * comentário em cima da arte (cada arquivo com os seus pontos); os demais tipos viram miniatura.
 */
export function PaginasDaVersao({
  versao,
  extras,
  urls,
  pedidoId,
  anotacoes,
  anotavel,
  podeComentar,
  podeResolver,
  grande = true,
}: {
  versao: {
    id: string;
    nome: string;
    caminho: string;
    tipo_mime: string | null;
  };
  extras: ArquivoExtra[];
  urls: Map<string, string>;
  pedidoId: string;
  anotacoes: (AnotacaoArte & { arquivo_id: string | null })[];
  anotavel: boolean;
  podeComentar: boolean;
  podeResolver: boolean;
  grande?: boolean;
}) {
  const paginas = [
    {
      arquivoId: undefined as string | undefined,
      nome: versao.nome,
      caminho: versao.caminho,
      tipo_mime: versao.tipo_mime,
      baixar: `/pedidos/${pedidoId}/versoes/${versao.id}`,
    },
    ...extras
      .filter((e) => e.versao_id === versao.id)
      .sort((a, b) => a.ordem - b.ordem)
      .map((e) => ({
        arquivoId: e.id as string | undefined,
        nome: e.nome,
        caminho: e.caminho,
        tipo_mime: e.tipo_mime,
        baixar: `/pedidos/${pedidoId}/versoes/${versao.id}?arquivo=${e.id}`,
      })),
  ];
  return (
    <div className="flex flex-col gap-4">
      {paginas.map((p, i) => {
        const url = urls.get(p.caminho) ?? null;
        const tipo = tipoDeArquivo(p.tipo_mime, p.nome);
        return (
          <div key={p.arquivoId ?? "principal"}>
            {paginas.length > 1 && (
              <div className="mb-1.5 text-xs font-semibold text-muted-foreground">
                Arquivo {i + 1} de {paginas.length}
              </div>
            )}
            {anotavel && tipo === "imagem" && url ? (
              <AnotadorImagem
                key={`${versao.id}-${p.arquivoId ?? "p"}`}
                url={url}
                nome={p.nome}
                versaoId={versao.id}
                arquivoId={p.arquivoId}
                pedidoId={pedidoId}
                anotacoes={anotacoes.filter(
                  (a) => (a.arquivo_id ?? undefined) === p.arquivoId,
                )}
                podeComentar={podeComentar}
                podeResolver={podeResolver}
              />
            ) : (
              <GradeMiniaturas
                grande={grande}
                itens={[
                  {
                    id: p.arquivoId ?? versao.id,
                    nome: p.nome,
                    url,
                    baixar: p.baixar,
                    tipo,
                  },
                ]}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
