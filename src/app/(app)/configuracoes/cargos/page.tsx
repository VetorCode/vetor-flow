import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  PERMISSOES,
  ROTULOS_PERMISSAO,
  temPermissao,
  type Permissao,
} from "@/lib/permissoes";
import { salvarCargo } from "../actions";

export const metadata: Metadata = { title: "Cargos" };

type Cargo = {
  id: string;
  nome: string;
  tipo: "equipe" | "cliente";
  chave: string | null;
  permissoes: Permissao[];
};

function Permissoes({
  marcadas,
  desativado,
  prefixo,
}: {
  marcadas: string[];
  desativado: boolean;
  prefixo: string;
}) {
  return (
    <fieldset
      disabled={desativado}
      className="grid gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3"
    >
      <legend className="sr-only">Permissões</legend>
      {PERMISSOES.map((p) => (
        <label key={p} className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="permissoes"
            value={p}
            defaultChecked={marcadas.includes(p)}
            id={`${prefixo}-${p}`}
            className="mt-0.5 size-4 accent-[var(--primary)]"
          />
          {ROTULOS_PERMISSAO[p]}
        </label>
      ))}
    </fieldset>
  );
}

export default async function CargosPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const podeEditar = temPermissao(ativo.cargo.permissoes, "membros.gerenciar");

  const supabase = await criarClienteServidor();
  const [{ data: cargos }, { data: membros }, { data: extras }] =
    await Promise.all([
      supabase
        .from("cargos")
        .select("id, nome, tipo, chave, permissoes")
        .eq("agencia_id", ativo.agencia.id)
        .is("excluido_em", null)
        .order("tipo")
        .order("nome"),
      supabase
        .from("membros")
        .select("id, cargo_id")
        .eq("agencia_id", ativo.agencia.id)
        .eq("ativo", true),
      supabase
        .from("membros_cargos")
        .select("membro_id, cargo_id")
        .eq("agencia_id", ativo.agencia.id)
        .is("excluido_em", null),
    ]);
  // conta quem tem o cargo como principal ou como extra (só de membros ativos)
  const ativos = new Set((membros ?? []).map((m) => m.id as string));
  const qtd = (id: string) =>
    (membros ?? []).filter((m) => m.cargo_id === id).length +
    (extras ?? []).filter(
      (e) => e.cargo_id === id && ativos.has(e.membro_id as string),
    ).length;
  const lista = (cargos ?? []) as Cargo[];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        O cargo é a lista do que a pessoa pode fazer. Cargos sem permissões
        extras (Designer, Redator...) concluem as tarefas da própria função.
        {!podeEditar && " Só quem gerencia membros altera cargos."}
      </p>

      {podeEditar && (
        <section
          aria-labelledby="t-novo-cargo"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-novo-cargo" className="mb-4 text-base font-semibold">
            Novo cargo
          </h2>
          <FormAcao
            acao={salvarCargo}
            limparAoSalvar
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2 sm:max-w-xs">
              <label htmlFor="novo-cargo-nome" className="text-sm font-medium">
                Nome
              </label>
              <Input
                id="novo-cargo-nome"
                name="nome"
                required
                placeholder="Ex.: Coordenador de conteúdo"
              />
            </div>
            <Permissoes marcadas={[]} desativado={false} prefixo="novo" />
            <div>
              <BotaoEnviar>Criar cargo</BotaoEnviar>
            </div>
          </FormAcao>
        </section>
      )}

      {lista.map((c) => {
        const travado =
          c.chave === "dono" || c.tipo === "cliente" || !podeEditar;
        return (
          <section
            key={c.id}
            aria-label={c.nome}
            className="rounded-xl border bg-card p-5"
          >
            <FormAcao
              acao={salvarCargo}
              mostrarOk
              className="flex flex-col gap-4"
            >
              <input type="hidden" name="id" value={c.id} />
              <div className="flex flex-wrap items-center gap-3">
                {podeEditar && c.chave !== "dono" ? (
                  <>
                    <label htmlFor={`nome-${c.id}`} className="sr-only">
                      Nome do cargo
                    </label>
                    <Input
                      id={`nome-${c.id}`}
                      name="nome"
                      defaultValue={c.nome}
                      className="h-9 w-64 font-semibold"
                    />
                  </>
                ) : (
                  <>
                    <input type="hidden" name="nome" value={c.nome} />
                    <h2 className="text-base font-semibold">{c.nome}</h2>
                  </>
                )}
                <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-secondary-foreground">
                  {c.tipo === "cliente" ? "Cliente" : "Equipe"} · {qtd(c.id)}{" "}
                  {qtd(c.id) === 1 ? "pessoa" : "pessoas"}
                </span>
                {c.chave === "dono" && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="size-3" /> Tem todas as permissões e não
                    pode ser alterado
                  </span>
                )}
              </div>
              {c.tipo === "cliente" ? (
                <p className="text-sm text-muted-foreground">
                  O que cada contato de cliente pode fazer (pedir, comentar,
                  aprovar) é definido no convite e no cadastro do cliente.
                </p>
              ) : (
                <Permissoes
                  marcadas={c.permissoes}
                  desativado={travado}
                  prefixo={c.id}
                />
              )}
              {podeEditar && c.chave !== "dono" && (
                <div>
                  <BotaoEnviar variante="outline">Salvar</BotaoEnviar>
                </div>
              )}
            </FormAcao>
          </section>
        );
      })}
    </>
  );
}
