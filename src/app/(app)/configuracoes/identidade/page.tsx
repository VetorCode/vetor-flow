import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { CampoImagens } from "@/components/campo-imagens";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { salvarIdentidadeAgencia, type LogoAgencia } from "../actions";

export const metadata: Metadata = { title: "Identidade da agência" };

type Marca = {
  cor_destaque?: string;
  logo_caminho?: string;
  logos?: LogoAgencia[];
  logo_principal?: string;
  icone_caminho?: string;
};

const miniatura =
  "flex h-16 w-28 shrink-0 items-center justify-center rounded-lg border bg-white p-1.5";

export default async function IdentidadePage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const podeEditar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("agencias")
    .select("marca")
    .eq("id", ativo.agencia.id)
    .single();
  const marca = (data?.marca ?? {}) as Marca;

  // o logo único de antes aparece como o primeiro da lista
  const logos: LogoAgencia[] = [
    ...(marca.logos ?? []),
    ...(!marca.logos?.length && marca.logo_caminho
      ? [{ id: "antigo", caminho: marca.logo_caminho, nome: "Logo" }]
      : []),
  ];
  const principal =
    logos.find((l) => l.id === marca.logo_principal)?.id ?? logos[0]?.id;

  const caminhos = [...logos.map((l) => l.caminho), marca.icone_caminho].filter(
    (c): c is string => !!c,
  );
  const urls = new Map<string, string>();
  if (caminhos.length) {
    const { data: assinadas } = await supabase.storage
      .from("arquivos")
      .createSignedUrls(caminhos, 3600);
    for (const a of assinadas ?? [])
      if (a.path && a.signedUrl) urls.set(a.path, a.signedUrl);
  }
  const iconeUrl = marca.icone_caminho ? urls.get(marca.icone_caminho) : null;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Os logos e a cor da agência aparecem na capa e no topo dos relatórios
        dos clientes, ao lado da identidade do cliente. O rodapé sempre leva o
        Vetor Flow.
      </p>

      <FormAcao
        acao={salvarIdentidadeAgencia}
        mostrarOk
        limparAoSalvar
        className="flex max-w-2xl flex-col gap-5"
      >
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <header>
            <h2 className="text-[15px] font-semibold">Logos</h2>
            <p className="text-[13px] text-muted-foreground">
              Guarde quantas versões quiser (horizontal, vertical, colorida…) e
              escolha qual vai nos relatórios.
            </p>
          </header>

          {logos.length > 0 && (
            <ul className="flex flex-col gap-2">
              {logos.map((l) => {
                const url = urls.get(l.caminho);
                return (
                  <li
                    key={l.id}
                    className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5"
                  >
                    <div className={miniatura}>
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
                        <img
                          src={url}
                          alt={`Logo ${l.nome}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          sem prévia
                        </span>
                      )}
                    </div>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {l.nome}
                    </span>
                    {podeEditar && (
                      <>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="principal"
                            value={l.id}
                            defaultChecked={l.id === principal}
                          />
                          Usar nos relatórios
                        </label>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          <input type="checkbox" name="remover" value={l.id} />
                          Remover
                        </label>
                      </>
                    )}
                    {!podeEditar && l.id === principal && (
                      <span className="text-[12px] text-muted-foreground">
                        Em uso nos relatórios
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {podeEditar && (
            <CampoImagens
              name="logos"
              multiplo
              titulo="Arraste os logos aqui ou clique para escolher"
              ajuda="PNG ou JPG, até 1,5 MB cada (3,8 MB por vez), no máximo 8 logos. Prefira fundo transparente ou branco."
            />
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <header>
            <h2 className="text-[15px] font-semibold">Ícone (opcional)</h2>
            <p className="text-[13px] text-muted-foreground">
              Só o símbolo da marca, em formato quadrado. Entra no lugar do logo
              quando a agência não tiver um logo cadastrado.
            </p>
          </header>
          {iconeUrl && (
            <div className="flex items-center gap-3">
              <div className="flex size-16 items-center justify-center rounded-lg border bg-white p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage */}
                <img
                  src={iconeUrl}
                  alt="Ícone atual da agência"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              {podeEditar && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" name="remover_icone" />
                  Remover o ícone
                </label>
              )}
            </div>
          )}
          {podeEditar && (
            <CampoImagens
              name="icone"
              titulo="Arraste o ícone aqui ou clique para escolher"
              ajuda="PNG ou JPG, até 1,5 MB. Uma imagem quadrada fica melhor."
            />
          )}
        </section>

        <section className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <label htmlFor="cor" className="text-[15px] font-semibold">
            Cor da agência
          </label>
          <input
            id="cor"
            name="cor"
            type="color"
            defaultValue={marca.cor_destaque ?? "#0e7c74"}
            disabled={!podeEditar}
            className="h-10 w-20 cursor-pointer rounded-md border bg-card"
          />
          <span className="text-[12px] text-muted-foreground">
            É o fundo da capa do relatório. O texto muda para branco ou preto
            sozinho, conforme a cor.
          </span>
        </section>

        {podeEditar ? (
          <div>
            <BotaoEnviar tamanho="default">Salvar identidade</BotaoEnviar>
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            Só quem tem a permissão de editar configurações altera a identidade.
          </p>
        )}
      </FormAcao>
    </>
  );
}
