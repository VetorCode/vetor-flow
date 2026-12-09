import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { removerUnidade, salvarUnidade } from "../actions";

export const metadata: Metadata = { title: "Unidades" };

export default async function UnidadesPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const podeEditar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );

  const supabase = await criarClienteServidor();
  const { data: unidades } = await supabase
    .from("unidades")
    .select("id, nome, cor")
    .eq("agencia_id", ativo.agencia.id)
    .is("excluido_em", null)
    .order("nome");

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Unidades separam as frentes da agência (ex.: Agência, Produtora,
        Eventos) nos filtros e relatórios.
      </p>

      <section className="overflow-hidden rounded-xl border bg-card">
        <ul>
          {(unidades ?? []).map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0"
            >
              {podeEditar ? (
                <>
                  <FormAcao
                    acao={salvarUnidade}
                    className="flex flex-1 flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="id" value={u.id} />
                    <label className="sr-only" htmlFor={`cor-${u.id}`}>
                      Cor
                    </label>
                    <input
                      id={`cor-${u.id}`}
                      type="color"
                      name="cor"
                      defaultValue={u.cor ?? "#0E7C74"}
                      className="size-9 cursor-pointer rounded-md border bg-card p-1"
                    />
                    <label className="sr-only" htmlFor={`nome-${u.id}`}>
                      Nome
                    </label>
                    <Input
                      id={`nome-${u.id}`}
                      name="nome"
                      defaultValue={u.nome}
                      className="h-9 w-64"
                    />
                    <BotaoEnviar variante="outline">Salvar</BotaoEnviar>
                  </FormAcao>
                  <FormAcao
                    acao={removerUnidade}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="id" value={u.id} />
                    <BotaoEnviar variante="ghost">Remover</BotaoEnviar>
                  </FormAcao>
                </>
              ) : (
                <span className="flex items-center gap-2.5 font-medium">
                  <span
                    className="size-3 rounded-full"
                    style={{ background: u.cor ?? "#0E7C74" }}
                    aria-hidden="true"
                  />
                  {u.nome}
                </span>
              )}
            </li>
          ))}
        </ul>
        {podeEditar && (
          <FormAcao
            acao={salvarUnidade}
            limparAoSalvar
            className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-5 py-3"
          >
            <label className="sr-only" htmlFor="nova-cor">
              Cor
            </label>
            <input
              id="nova-cor"
              type="color"
              name="cor"
              defaultValue="#2563EB"
              className="size-9 cursor-pointer rounded-md border bg-card p-1"
            />
            <label className="sr-only" htmlFor="nova-unidade">
              Nome da nova unidade
            </label>
            <Input
              id="nova-unidade"
              name="nome"
              placeholder="Nova unidade (ex.: Produtora)"
              className="h-9 w-64"
            />
            <BotaoEnviar>Adicionar</BotaoEnviar>
          </FormAcao>
        )}
      </section>
    </>
  );
}
