import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dinheiro } from "@/lib/contratos";
import { temPermissao } from "@/lib/permissoes";
import { ROTULO_COBRANCA_ITEM } from "@/lib/propostas";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarPacotes } from "../../propostas/dados";
import { excluirPacote } from "../actions";
import { EditorPacote } from "./editor-pacote";

export const metadata: Metadata = { title: "Pacotes de serviços" };

export default async function PacotesPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  if (!temPermissao(ativo.cargo.permissoes, "configuracoes.editar"))
    return (
      <p className="text-sm text-muted-foreground">
        Só o gestor ou o dono monta pacotes de serviços.
      </p>
    );
  const supabase = await criarClienteServidor();
  const [pacotes, { data: servicos }] = await Promise.all([
    carregarPacotes(supabase, ativo.agencia.id),
    supabase
      .from("servicos")
      .select("id, nome, descricao, inclui, valor_padrao, periodicidade_padrao")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome"),
  ]);
  const catalogo = (servicos ?? []) as unknown as React.ComponentProps<
    typeof EditorPacote
  >["servicos"];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Um pacote é um conjunto de serviços já com quantidade, cobrança e valor.
        Na proposta, o comercial escolhe o pacote e todos os serviços entram de
        uma vez (cada um ainda pode ser ajustado naquela proposta).
      </p>

      {pacotes.map((p) => {
        const mensal = p.itens
          .filter((i) => i.periodicidade === "mensal")
          .reduce((t, i) => t + i.quantidade * Number(i.valor_unitario), 0);
        return (
          <details key={p.id} className="rounded-xl border bg-card">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 px-5 py-3.5">
              <span className="font-semibold">{p.nome}</span>
              <span className="text-sm text-muted-foreground">
                {p.itens.length} {p.itens.length === 1 ? "serviço" : "serviços"}
                {mensal > 0 && ` · ${dinheiro(mensal)} por mês`}
              </span>
            </summary>
            <div className="flex flex-col gap-4 border-t px-5 py-4">
              <ul className="text-sm text-muted-foreground">
                {p.itens.map((i, n) => (
                  <li key={n}>
                    {i.quantidade}× {i.titulo} ·{" "}
                    {ROTULO_COBRANCA_ITEM[i.periodicidade]} ·{" "}
                    {dinheiro(Number(i.valor_unitario))}
                  </li>
                ))}
              </ul>
              <EditorPacote pacote={p} servicos={catalogo} />
              <FormAcao acao={excluirPacote}>
                <input type="hidden" name="id" value={p.id} />
                <BotaoEnviar variante="outline">Excluir pacote</BotaoEnviar>
              </FormAcao>
            </div>
          </details>
        );
      })}

      <section
        aria-labelledby="t-novo-pacote"
        className="rounded-xl border bg-card p-5"
      >
        <h2 id="t-novo-pacote" className="mb-3 text-base font-semibold">
          Novo pacote
        </h2>
        <EditorPacote pacote={null} servicos={catalogo} />
      </section>
    </>
  );
}
