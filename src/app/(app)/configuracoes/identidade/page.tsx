import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { KitDeMarca } from "@/components/kit-marca/kit-de-marca";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { salvarCorAgencia } from "../actions";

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
  const cor = ((data?.marca ?? {}) as { cor_destaque?: string }).cor_destaque;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        O kit de marca da agência segue o mesmo padrão do kit de cada cliente.
        Nos relatórios, a capa usa a cor e o logo da agência ao lado dos do
        cliente, e o sistema escolhe sozinho a versão certa para cada fundo
        (negativo em fundo escuro, positivo em fundo claro). O rodapé sempre
        leva o Vetor Flow.
      </p>

      <section className="flex max-w-xl flex-col gap-2 rounded-xl border bg-card p-5">
        <FormAcao
          acao={salvarCorAgencia}
          mostrarOk
          className="flex flex-wrap items-end gap-4"
        >
          <div className="flex flex-col gap-2">
            <label htmlFor="cor" className="text-[15px] font-semibold">
              Cor da agência
            </label>
            <input
              id="cor"
              name="cor"
              type="color"
              defaultValue={cor ?? "#0e7c74"}
              disabled={!podeEditar}
              className="h-10 w-20 cursor-pointer rounded-md border bg-card"
            />
          </div>
          {podeEditar && <BotaoEnviar>Salvar cor</BotaoEnviar>}
        </FormAcao>
        <span className="text-[12px] text-muted-foreground">
          É o fundo da capa do relatório. O texto muda para branco ou preto
          sozinho, conforme a cor.
        </span>
      </section>

      <KitDeMarca clienteId={null} podeEditar={podeEditar} />
      {!podeEditar && (
        <p className="text-[13px] text-muted-foreground">
          Só quem tem a permissão de editar configurações altera a identidade.
        </p>
      )}
    </>
  );
}
