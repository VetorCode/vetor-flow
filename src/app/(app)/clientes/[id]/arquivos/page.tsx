import type { Metadata } from "next";
import { Download, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { FormAcao } from "@/components/form-acao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CATEGORIAS_ARQUIVO, type CategoriaArquivo } from "@/lib/clientes";
import { tamanhoLegivel } from "@/lib/texto";
import { removerArquivo } from "../../actions";
import { carregarCliente } from "../../dados";
import { EnviarArquivos } from "./enviar-arquivos";

export const metadata: Metadata = { title: "Arquivos do cliente" };

type Arquivo = {
  id: string;
  nome: string;
  categoria: CategoriaArquivo;
  tamanho: number | null;
  tipo_mime: string | null;
  criado_em: string;
};

export default async function ArquivosPage({
  params,
}: PageProps<"/clientes/[id]/arquivos">) {
  const { id } = await params;
  const { cliente, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("arquivos_cliente")
    .select("id, nome, categoria, tamanho, tipo_mime, criado_em")
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .order("criado_em", { ascending: false });
  const arquivos = (data ?? []) as Arquivo[];
  const grupos = (Object.keys(CATEGORIAS_ARQUIVO) as CategoriaArquivo[])
    .map((cat) => ({ cat, itens: arquivos.filter((a) => a.categoria === cat) }))
    .filter((g) => g.itens.length);

  return (
    <>
      {podeEditar && (
        <section
          aria-labelledby="t-enviar"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-enviar" className="mb-4 text-base font-semibold">
            Enviar arquivos
          </h2>
          <EnviarArquivos clienteId={cliente.id} />
        </section>
      )}

      {!grupos.length && (
        <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          Nenhum arquivo ainda. Logo, manual de marca e fotos ficam aqui para a
          equipe toda.
        </p>
      )}

      {grupos.map(({ cat, itens }) => (
        <section
          key={cat}
          aria-label={CATEGORIAS_ARQUIVO[cat]}
          className="overflow-hidden rounded-xl border bg-card"
        >
          <h2 className="border-b px-5 py-3.5 text-base font-semibold">
            {CATEGORIAS_ARQUIVO[cat]}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({itens.length})
            </span>
          </h2>
          <ul>
            {itens.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 border-b px-5 py-3 last:border-0"
              >
                {a.tipo_mime?.startsWith("image/") ? (
                  <ImageIcon
                    className="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                ) : (
                  <FileText
                    className="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.nome}</div>
                  <div className="text-xs text-muted-foreground">
                    {[
                      tamanhoLegivel(a.tamanho),
                      new Date(a.criado_em).toLocaleDateString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <a
                  href={`/clientes/${cliente.id}/arquivos/${a.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold hover:bg-muted"
                >
                  <Download className="size-4" /> Baixar
                </a>
                {podeEditar && (
                  <FormAcao acao={removerArquivo}>
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={a.id} />
                    <button
                      type="submit"
                      aria-label={`Remover ${a.nome}`}
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </FormAcao>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
