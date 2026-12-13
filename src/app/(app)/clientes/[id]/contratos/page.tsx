import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  PERIODICIDADES,
  REGRAS_EXCEDENTE,
  STATUS_CONTRATO,
  competenciaAtual,
  dataBr,
  diasParaFim,
  dinheiro,
  situacaoFranquia,
  type Saldo,
} from "@/lib/contratos";
import { cn } from "@/lib/utils";
import {
  adicionarItem,
  autorizarExcedente,
  criarContrato,
  removerContrato,
  removerItem,
  salvarContrato,
  salvarItem,
} from "../../../contratos/actions";
import { carregarCliente } from "../../dados";
import { BarraFranquia } from "./barra-franquia";
import { Entregaveis, type Atraso, type Entregavel } from "./entregaveis";
import { MarcasDoCliente, type MarcaDoCliente } from "./marcas-do-cliente";
import {
  CamposContrato,
  CamposItem,
  type Contrato,
  type ItemContrato,
} from "./campos";

export const metadata: Metadata = { title: "Contratos do cliente" };

const COR_STATUS: Record<keyof typeof STATUS_CONTRATO, string> = {
  rascunho: "bg-muted text-muted-foreground",
  ativo: "bg-accent text-accent-foreground",
  encerrado: "bg-muted text-muted-foreground",
  cancelado: "bg-red-50 text-red-700",
};

export default async function ContratosPage({
  params,
}: PageProps<"/clientes/[id]/contratos">) {
  const { id } = await params;
  const {
    cliente,
    podeEditar,
    podeVerContratos,
    podeEditarContratos,
    podeAutorizarExcedente,
  } = await carregarCliente(id);
  if (!podeVerContratos) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: contratosBd }, { data: servicosBd }, { data: formatosBd }] =
    await Promise.all([
      supabase
        .from("contratos")
        .select(
          "id, titulo, status, tipo, vigencia_inicio, vigencia_fim, modelo_cobranca, valor_mensal, valor_por_km, emergencia_cobrada, valor_emergencia, sla, reajuste, franquia_acumulativa",
        )
        .eq("cliente_id", cliente.id)
        .is("excluido_em", null)
        .order("vigencia_inicio", { ascending: false }),
      supabase
        .from("servicos")
        .select("id, nome")
        .is("excluido_em", null)
        .order("ordem")
        .order("nome"),
      supabase
        .from("formatos")
        .select("id, nome, servico_id")
        .is("excluido_em", null)
        .order("ordem")
        .order("nome"),
    ]);
  const contratos = (contratosBd ?? []) as Contrato[];
  const servicos = (servicosBd ?? []) as { id: string; nome: string }[];
  const formatos = (formatosBd ?? []) as {
    id: string;
    nome: string;
    servico_id: string;
  }[];

  const { data: itensBd } = contratos.length
    ? await supabase
        .from("contrato_itens")
        .select(
          "id, contrato_id, formato_id, servico_id, marca_id, quantidade, periodicidade, alerta_percentual, regra_excedente, valor_unitario",
        )
        .in(
          "contrato_id",
          contratos.map((c) => c.id),
        )
        .is("excluido_em", null)
        .order("criado_em")
    : { data: [] };
  const itens = (itensBd ?? []) as ItemContrato[];

  const idsProjeto = contratos
    .filter((c) => c.tipo === "projeto")
    .map((c) => c.id);
  const [{ data: entBd }, { data: atrasosBd }] = idsProjeto.length
    ? await Promise.all([
        supabase
          .from("contrato_entregaveis")
          .select(
            "id, contrato_id, titulo, descricao, prazo, estado, entregue_em",
          )
          .in("contrato_id", idsProjeto)
          .is("excluido_em", null)
          .order("prazo", { ascending: true, nullsFirst: false })
          .order("criado_em"),
        supabase
          .from("contrato_atrasos")
          .select("id, contrato_id, dias, motivo, criado_em")
          .in("contrato_id", idsProjeto)
          .order("criado_em", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];
  const entregaveis = (entBd ?? []) as Entregavel[];
  const atrasos = (atrasosBd ?? []) as Atraso[];

  const atual = competenciaAtual();
  const { data: saldosBd } = itens.length
    ? await supabase
        .from("saldo_contrato")
        .select("*")
        .in(
          "contrato_item_id",
          itens.map((i) => i.id),
        )
        .in("competencia", [atual, "vigencia"])
    : { data: [] };
  const saldos = (saldosBd ?? []) as Saldo[];

  const { data: marcasBd } = await supabase
    .from("marcas")
    .select("id, nome, cor")
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .order("nome");
  const marcas = (marcasBd ?? []) as MarcaDoCliente[];
  const marcaDe = (i: ItemContrato) =>
    marcas.find((m) => m.id === i.marca_id)?.nome;

  const nomeDoItem = (i: ItemContrato) => {
    if (i.formato_id) {
      const f = formatos.find((x) => x.id === i.formato_id);
      return `${f?.nome ?? "Formato"} · ${servicos.find((s) => s.id === f?.servico_id)?.nome ?? ""}`.replace(
        / · $/,
        "",
      );
    }
    return `${servicos.find((s) => s.id === i.servico_id)?.nome ?? "Serviço"} (todos os formatos)`;
  };

  return (
    <>
      <MarcasDoCliente
        clienteId={cliente.id}
        marcas={marcas}
        podeEditar={podeEditar}
      />
      <p className="text-sm text-muted-foreground">
        O saldo é calculado a partir dos lançamentos de cada peça (reserva,
        entrega e estorno). Ninguém digita o saldo à mão.
      </p>

      {podeEditarContratos && (
        <details className="rounded-xl border bg-card">
          <summary className="cursor-pointer px-5 py-3.5 text-base font-semibold">
            Novo contrato
          </summary>
          <FormAcao
            acao={criarContrato}
            limparAoSalvar
            mostrarOk
            className="flex flex-col gap-4 border-t p-5"
          >
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <CamposContrato prefixo="novo" />
            <div>
              <BotaoEnviar tamanho="default">Criar contrato</BotaoEnviar>
            </div>
          </FormAcao>
        </details>
      )}

      {!contratos.length && (
        <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          Este cliente ainda não tem contrato.
          {podeEditarContratos ? " Crie o primeiro acima." : ""}
        </p>
      )}

      {contratos.map((c) => {
        const daquele = itens.filter((i) => i.contrato_id === c.id);
        const dias = c.status === "ativo" ? diasParaFim(c.vigencia_fim) : null;
        const vencendo = dias !== null && dias <= 60;
        return (
          <section
            key={c.id}
            aria-label={c.titulo}
            className="overflow-hidden rounded-xl border bg-card"
          >
            <header className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                  {c.titulo}
                  {c.tipo === "projeto" && (
                    <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                      Projeto
                    </span>
                  )}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {dataBr(c.vigencia_inicio)} a{" "}
                  {c.vigencia_fim ? dataBr(c.vigencia_fim) : "sem data de fim"}
                  {c.valor_mensal !== null &&
                    ` · ${dinheiro(c.valor_mensal)} por mês`}
                  {c.valor_por_km !== null &&
                    ` · ${dinheiro(c.valor_por_km)} por km`}
                  {c.emergencia_cobrada && c.valor_emergencia !== null
                    ? ` · emergência cobrada: ${dinheiro(c.valor_emergencia)}`
                    : " · emergência sem cobrança"}
                  {c.franquia_acumulativa && " · franquia acumulativa"}
                </p>
                {vencendo && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-amber-800">
                    <AlertTriangle className="size-4" aria-hidden="true" />
                    {dias! < 0
                      ? `Vigência vencida há ${-dias!} dias.`
                      : `Vigência termina em ${dias} dias.`}{" "}
                    Hora de renovar.
                  </p>
                )}
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium",
                  COR_STATUS[c.status],
                )}
              >
                {STATUS_CONTRATO[c.status]}
              </span>
            </header>

            {c.tipo === "projeto" && (
              <Entregaveis
                clienteId={cliente.id}
                contratoId={c.id}
                entregaveis={entregaveis.filter((e) => e.contrato_id === c.id)}
                atrasos={atrasos.filter((a) => a.contrato_id === c.id)}
                podeEditar={podeEditarContratos}
              />
            )}

            <ul>
              {daquele.map((i) => {
                const saldo = saldos.find((s) => s.contrato_item_id === i.id);
                const situacao = saldo ? situacaoFranquia(saldo) : "ok";
                const nome = nomeDoItem(i);
                const faltaAutorizar = saldo
                  ? saldo.excedente - saldo.excedente_autorizado
                  : 0;
                return (
                  <li key={i.id} className="border-b px-5 py-4 last:border-0">
                    <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="font-medium">{nome}</h3>
                      {marcaDe(i) && (
                        <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                          {marcaDe(i)}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {i.quantidade} · {PERIODICIDADES[i.periodicidade]} ·
                        aviso em {i.alerta_percentual}% · excedente:{" "}
                        {REGRAS_EXCEDENTE[i.regra_excedente].toLowerCase()}
                        {i.valor_unitario !== null &&
                          ` · ${dinheiro(i.valor_unitario)} cada`}
                      </span>
                    </div>
                    {saldo ? (
                      <BarraFranquia saldo={saldo} nome={nome} />
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Sem movimento ainda.
                      </p>
                    )}

                    {podeAutorizarExcedente &&
                      saldo &&
                      situacao === "excedente" &&
                      i.regra_excedente !== "bloquear" && (
                        <FormAcao
                          acao={autorizarExcedente}
                          mostrarOk
                          className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-red-50/60 p-3"
                        >
                          <input
                            type="hidden"
                            name="cliente_id"
                            value={cliente.id}
                          />
                          <input type="hidden" name="item_id" value={i.id} />
                          <input
                            type="hidden"
                            name="competencia"
                            value={
                              saldo.competencia === "vigencia"
                                ? atual
                                : saldo.competencia
                            }
                          />
                          <div className="flex w-24 flex-col gap-1">
                            <label
                              htmlFor={`aut-q-${i.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Quantas
                            </label>
                            <Input
                              id={`aut-q-${i.id}`}
                              name="quantidade"
                              type="number"
                              min={1}
                              defaultValue={faltaAutorizar}
                              className="h-9"
                            />
                          </div>
                          <div className="flex w-32 flex-col gap-1">
                            <label
                              htmlFor={`aut-v-${i.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Valor (R$)
                            </label>
                            <Input
                              id={`aut-v-${i.id}`}
                              name="valor"
                              inputMode="decimal"
                              className="h-9"
                              placeholder="450,00"
                            />
                          </div>
                          <div className="flex min-w-48 flex-1 flex-col gap-1">
                            <label
                              htmlFor={`aut-o-${i.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Observação
                            </label>
                            <Input
                              id={`aut-o-${i.id}`}
                              name="observacao"
                              className="h-9"
                              placeholder="Cliente aprovou por e-mail"
                            />
                          </div>
                          <BotaoEnviar variante="outline" className="h-9">
                            Autorizar excedente
                          </BotaoEnviar>
                        </FormAcao>
                      )}
                    {saldo &&
                      situacao === "excedente" &&
                      i.regra_excedente === "bloquear" && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Este item bloqueia excedente: novas peças ficam
                          paradas até o contrato mudar.
                        </p>
                      )}

                    {podeEditarContratos && (
                      <details className="mt-3">
                        <summary className="w-fit cursor-pointer text-sm font-medium text-primary">
                          Editar item
                        </summary>
                        <div className="mt-3 flex flex-wrap items-start gap-3">
                          <FormAcao
                            acao={salvarItem}
                            mostrarOk
                            className="flex min-w-0 flex-1 flex-col gap-3"
                          >
                            <input
                              type="hidden"
                              name="cliente_id"
                              value={cliente.id}
                            />
                            <input type="hidden" name="id" value={i.id} />
                            <CamposItem i={i} prefixo={i.id} />
                            <div>
                              <BotaoEnviar variante="outline">
                                Salvar item
                              </BotaoEnviar>
                            </div>
                          </FormAcao>
                          <FormAcao acao={removerItem}>
                            <input
                              type="hidden"
                              name="cliente_id"
                              value={cliente.id}
                            />
                            <input type="hidden" name="id" value={i.id} />
                            <button
                              type="submit"
                              aria-label={`Remover ${nome}`}
                              className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </FormAcao>
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
              {!daquele.length && (
                <li className="px-5 py-5 text-sm text-muted-foreground">
                  Nenhum item na franquia ainda.
                </li>
              )}
            </ul>

            {podeEditarContratos && (
              <div className="flex flex-col gap-3 border-t bg-muted/40 px-5 py-3">
                <details>
                  <summary className="w-fit cursor-pointer text-sm font-medium text-primary">
                    Adicionar item à franquia
                  </summary>
                  <FormAcao
                    acao={adicionarItem}
                    limparAoSalvar
                    mostrarOk
                    className="mt-3 flex flex-col gap-3"
                  >
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="contrato_id" value={c.id} />
                    <div className="flex max-w-md flex-col gap-1.5">
                      <label
                        htmlFor={`alvo-${c.id}`}
                        className="text-sm font-medium"
                      >
                        Formato ou serviço
                      </label>
                      <select
                        id={`alvo-${c.id}`}
                        name="alvo"
                        required
                        defaultValue=""
                        className={seletor}
                      >
                        <option value="" disabled>
                          Escolha…
                        </option>
                        {servicos.map((s) => (
                          <optgroup key={s.id} label={s.nome}>
                            <option value={`servico:${s.id}`}>
                              {s.nome} (todos os formatos)
                            </option>
                            {formatos
                              .filter((f) => f.servico_id === s.id)
                              .map((f) => (
                                <option key={f.id} value={`formato:${f.id}`}>
                                  {f.nome}
                                </option>
                              ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                    {marcas.length > 0 && (
                      <div className="flex max-w-md flex-col gap-1.5">
                        <label
                          htmlFor={`marca-${c.id}`}
                          className="text-sm font-medium"
                        >
                          Marca
                        </label>
                        <select
                          id={`marca-${c.id}`}
                          name="marca_id"
                          defaultValue=""
                          className={seletor}
                        >
                          <option value="">Cliente todo (sem marca)</option>
                          {marcas.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <CamposItem prefixo={`novo-${c.id}`} />
                    <div>
                      <BotaoEnviar>Adicionar item</BotaoEnviar>
                    </div>
                  </FormAcao>
                </details>
                <details>
                  <summary className="w-fit cursor-pointer text-sm font-medium text-primary">
                    Editar contrato
                  </summary>
                  <div className="mt-3 flex flex-wrap items-start gap-3">
                    <FormAcao
                      acao={salvarContrato}
                      mostrarOk
                      className="flex min-w-0 flex-1 flex-col gap-4"
                    >
                      <input
                        type="hidden"
                        name="cliente_id"
                        value={cliente.id}
                      />
                      <input type="hidden" name="id" value={c.id} />
                      <CamposContrato c={c} prefixo={c.id} />
                      <div>
                        <BotaoEnviar variante="outline">
                          Salvar contrato
                        </BotaoEnviar>
                      </div>
                    </FormAcao>
                    <FormAcao acao={removerContrato}>
                      <input
                        type="hidden"
                        name="cliente_id"
                        value={cliente.id}
                      />
                      <input type="hidden" name="id" value={c.id} />
                      <BotaoEnviar variante="ghost">
                        Remover contrato
                      </BotaoEnviar>
                    </FormAcao>
                  </div>
                </details>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
