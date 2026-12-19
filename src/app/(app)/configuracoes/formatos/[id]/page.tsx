import { ROTULO_TIPO_DO_FORMATO } from "@/lib/tipos-peca";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import {
  ROTULOS_TIPO_TAREFA,
  diasUteis,
  resumoPrazo,
  type TipoTarefa,
} from "@/lib/formatos";
import {
  moverTarefa,
  removerTarefa,
  salvarFormato,
  salvarTarefa,
} from "../../actions";
import { TarefaCampos } from "./tarefa-campos";

export const metadata: Metadata = { title: "Formato" };

type Tarefa = {
  id: string;
  ordem: number;
  titulo: string;
  tipo: TipoTarefa;
  cargo_id: string | null;
  dias: number;
  pos_publicacao: boolean;
};

const botaoIcone =
  "flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30";

export default async function FormatoPage({
  params,
}: PageProps<"/configuracoes/formatos/[id]">) {
  const { id } = await params;
  const { ativo } = await obterSessao();
  if (!ativo || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const podeEditar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );

  const supabase = await criarClienteServidor();
  const { data: formato } = await supabase
    .from("formatos")
    .select("id, nome, descricao, servico_id, ativo, tipo_peca")
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!formato) notFound();

  const [{ data: tarefas }, { data: cargos }, { data: servicos }] =
    await Promise.all([
      supabase
        .from("formato_tarefas")
        .select(
          "id, ordem, titulo, tipo, entrega, cargo_id, dias, pos_publicacao",
        )
        .eq("formato_id", id)
        .is("excluido_em", null)
        .order("ordem")
        .order("criado_em"),
      supabase
        .from("cargos")
        .select("id, nome")
        .eq("agencia_id", ativo.agencia.id)
        .eq("tipo", "equipe")
        .is("excluido_em", null)
        .order("nome"),
      supabase
        .from("servicos")
        .select("id, nome")
        .eq("agencia_id", ativo.agencia.id)
        .is("excluido_em", null)
        .order("nome"),
    ]);
  const lista = (tarefas ?? []) as Tarefa[];
  const { antes, depois } = resumoPrazo(lista);
  const nomeCargo = (c: string | null) =>
    cargos?.find((x) => x.id === c)?.nome ?? "Contatos do cliente";

  return (
    <>
      <Link
        href="/configuracoes/servicos"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Serviços e formatos
      </Link>

      <section
        aria-label="Dados do formato"
        className="rounded-xl border bg-card p-5"
      >
        {podeEditar ? (
          <FormAcao
            acao={salvarFormato}
            mostrarOk
            className="grid gap-4 sm:grid-cols-[1fr_220px]"
          >
            <input type="hidden" name="id" value={formato.id} />
            <div className="flex flex-col gap-2">
              <label htmlFor="formato-nome" className="text-sm font-medium">
                Nome do formato
              </label>
              <Input
                id="formato-nome"
                name="nome"
                defaultValue={formato.nome}
                className="text-base font-semibold"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="formato-servico" className="text-sm font-medium">
                Serviço
              </label>
              <select
                id="formato-servico"
                name="servico_id"
                defaultValue={formato.servico_id}
                className={seletor}
              >
                {(servicos ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="formato-tipo" className="text-sm font-medium">
                Tipo de peça
              </label>
              <select
                id="formato-tipo"
                name="tipo_peca"
                defaultValue={formato.tipo_peca}
                className={seletor}
              >
                {Object.entries(ROTULO_TIPO_DO_FORMATO).map(([chave, nome]) => (
                  <option key={chave} value={chave}>
                    {nome}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Define o tipo padrão da peça e o que o cliente vê para pedir. Só
                Social Media pede plataforma e data de publicação.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <label
                htmlFor="formato-descricao"
                className="text-sm font-medium"
              >
                Descrição (opcional)
              </label>
              <textarea
                id="formato-descricao"
                name="descricao"
                defaultValue={formato.descricao ?? ""}
                rows={2}
                placeholder="O que entra neste formato, medidas, observações para a equipe"
                className="rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <input type="hidden" name="ativo" value="off" />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="ativo"
                  defaultChecked={formato.ativo}
                  className="size-4 accent-[var(--primary)]"
                />
                Ativo (aparece ao criar pedidos)
              </label>
              <BotaoEnviar variante="outline">Salvar formato</BotaoEnviar>
            </div>
          </FormAcao>
        ) : (
          <>
            <h2 className="text-lg font-semibold">{formato.nome}</h2>
            {formato.descricao && (
              <p className="mt-1 text-sm text-muted-foreground">
                {formato.descricao}
              </p>
            )}
          </>
        )}
      </section>

      <section
        aria-labelledby="t-tarefas"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3.5">
          <h2 id="t-tarefas" className="text-base font-semibold">
            Tarefas, em ordem
          </h2>
          <p className="text-sm text-muted-foreground">
            {diasUteis(antes)} do início até a publicação
            {depois > 0 && ` · ${diasUteis(depois)} depois dela`}
          </p>
        </div>

        <ol>
          {lista.map((t, i) => (
            <li
              key={t.id}
              className="flex flex-wrap items-start gap-2 border-b px-5 py-3 last:border-0"
            >
              <span className="mt-5 flex h-9 w-6 items-center text-sm font-semibold text-muted-foreground">
                {i + 1}.
              </span>
              {podeEditar ? (
                <>
                  <FormAcao
                    acao={salvarTarefa}
                    className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="formato_id" value={formato.id} />
                    <TarefaCampos
                      prefixo={t.id}
                      cargos={cargos ?? []}
                      inicial={t}
                    />
                    <BotaoEnviar variante="outline" className="h-9">
                      Salvar
                    </BotaoEnviar>
                  </FormAcao>
                  <div className="mt-5 flex items-center gap-0.5">
                    <FormAcao acao={moverTarefa}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="direcao" value="subir" />
                      <button
                        type="submit"
                        disabled={i === 0}
                        aria-label={`Subir ${t.titulo}`}
                        className={botaoIcone}
                      >
                        <ArrowUp className="size-4" />
                      </button>
                    </FormAcao>
                    <FormAcao acao={moverTarefa}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="direcao" value="descer" />
                      <button
                        type="submit"
                        disabled={i === lista.length - 1}
                        aria-label={`Descer ${t.titulo}`}
                        className={botaoIcone}
                      >
                        <ArrowDown className="size-4" />
                      </button>
                    </FormAcao>
                    <FormAcao acao={removerTarefa}>
                      <input type="hidden" name="id" value={t.id} />
                      <button
                        type="submit"
                        aria-label={`Remover ${t.titulo}`}
                        className={`${botaoIcone} hover:text-destructive`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </FormAcao>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 py-1.5 text-sm">
                  <span className="font-medium">{t.titulo}</span>
                  <span className="text-muted-foreground">
                    {ROTULOS_TIPO_TAREFA[t.tipo]}
                  </span>
                  <span className="text-muted-foreground">
                    {nomeCargo(t.cargo_id)}
                  </span>
                  <span className="text-muted-foreground">
                    {diasUteis(t.dias)}
                    {t.pos_publicacao && " · depois da publicação"}
                  </span>
                </div>
              )}
            </li>
          ))}
          {!lista.length && (
            <li className="px-5 py-6 text-sm text-muted-foreground">
              Nenhuma tarefa ainda.
            </li>
          )}
        </ol>

        {podeEditar && (
          <FormAcao
            acao={salvarTarefa}
            limparAoSalvar
            className="flex flex-wrap items-end gap-2 border-t bg-muted/40 px-5 py-3"
          >
            <input type="hidden" name="formato_id" value={formato.id} />
            <span className="flex h-9 w-6 items-center text-sm font-semibold text-muted-foreground">
              +
            </span>
            <TarefaCampos prefixo="nova" cargos={cargos ?? []} />
            <BotaoEnviar className="h-9">Adicionar tarefa</BotaoEnviar>
          </FormAcao>
        )}
      </section>
    </>
  );
}
