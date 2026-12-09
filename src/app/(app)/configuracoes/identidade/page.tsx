import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { salvarIdentidadeAgencia } from "../actions";

export const metadata: Metadata = { title: "Identidade da agência" };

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
  const marca = (data?.marca ?? {}) as {
    cor_destaque?: string;
    logo_caminho?: string;
  };
  let logoUrl: string | null = null;
  if (marca.logo_caminho) {
    const { data: url } = await supabase.storage
      .from("arquivos")
      .createSignedUrl(marca.logo_caminho, 3600);
    logoUrl = url?.signedUrl ?? null;
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        O logo e a cor da agência aparecem na capa e no topo dos relatórios dos
        clientes, ao lado da identidade do cliente. O rodapé sempre leva o Vetor
        Flow.
      </p>

      <section className="max-w-xl rounded-xl border bg-card p-5">
        <FormAcao
          acao={salvarIdentidadeAgencia}
          mostrarOk
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Logo da agência</span>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
              <img
                src={logoUrl}
                alt="Logo atual da agência"
                className="h-16 max-w-52 rounded-lg border bg-white object-contain p-2"
              />
            ) : (
              <p className="text-[13px] text-muted-foreground">
                Nenhum logo enviado.
              </p>
            )}
            {podeEditar && (
              <>
                <input
                  type="file"
                  name="logo"
                  accept="image/png,image/jpeg"
                  className="text-sm"
                  aria-label="Enviar novo logo"
                />
                <span className="text-[12px] text-muted-foreground">
                  PNG ou JPG, até 1,5 MB. Prefira fundo transparente ou branco.
                </span>
                {logoUrl && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="remover_logo" /> Remover o logo
                    atual
                  </label>
                )}
              </>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="cor" className="text-sm font-medium">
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
          </div>

          {podeEditar ? (
            <div>
              <BotaoEnviar>Salvar identidade</BotaoEnviar>
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Só quem tem a permissão de editar configurações altera a
              identidade.
            </p>
          )}
        </FormAcao>
      </section>
    </>
  );
}
