import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Download, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import { dataBr } from "@/lib/contratos";
import {
  COMPLEXIDADE,
  COR_ESTADO_PEDIDO,
  COR_STATUS_PECA,
  ESTADO_PEDIDO,
  PRIORIDADE,
  ROTULO_FASE,
  STATUS_PECA,
  STATUS_TAREFA,
  TIPO_TAREFA,
  faseDoCliente,
  hojeIso,
  situacaoDoPrazo,
  type EstadoPedido,
  type StatusPeca,
  type StatusTarefa,
} from "@/lib/pedidos";
import {
  COR_ESTADO_VERSAO,
  ESTADO_VERSAO,
  tamanhoLegivel,
  textoRodadas,
  type EstadoVersao,
} from "@/lib/versoes";
import { faltaEntregar, type BriefingPeca, type Entrega } from "@/lib/entregas";
import { cn } from "@/lib/utils";
import {
  atribuirTarefa,
  cancelarPeca,
  cancelarPedido,
  concluirTarefa,
  descartarVersao,
  salvarPedido,
} from "../actions";
import { DecidirVersao } from "../decidir-versao";
import { EnviarVersao } from "../enviar-versao";
import { Devolver } from "../devolver";
import { CamposPedido, type PedidoForm } from "../campos";
import { Triagem } from "./triagem";
import { PainelReferencias } from "../referencias";
import type { Referencia } from "@/lib/referencias";
import { BriefingDaPeca } from "./briefing-peca";
import { carregarMembrosEquipe } from "../../clientes/dados";

export const metadata: Metadata = { title: "Pedido" };

type Pedido = PedidoForm & {
  id: string;
  numero: number;
  cliente_id: string;
  contrato_id: string | null;
  estado: EstadoPedido;
  origem: string;
  triagem_responsavel_id: string | null;
  prazo_triagem: string | null;
};
type Peca = {
  id: string;
  titulo: string;
  formato_id: string;
  plataforma: string | null;
  data_publicacao: string | null;
  status: StatusPeca;
  excedente: boolean;
  rodadas_ajuste_usadas: number;
};
type Versao = {
  id: string;
  peca_id: string;
  numero: number;
  nome: string;
  tamanho: number | null;
  observacao: string | null;
  estado: EstadoVersao;
  comentario_decisao: string | null;
  decidida_pela_equipe: boolean;
  criado_em: string;
  tarefa_id: string | null;
};
type Tarefa = {
  id: string;
  peca_id: string;
  ordem: number;
  titulo: string;
  tipo: keyof typeof TIPO_TAREFA;
  entrega: Entrega;
  cargo_id: string | null;
  pessoa_id: string | null;
  prazo: string | null;
  status: StatusTarefa;
  motivo_devolucao: string | null;
  devolucoes: number;
};

export default async function PedidoPage({
  params,
}: PageProps<"/pedidos/[id]">) {
  const { id } = await params;
  const { pessoa, ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();
  const perms = ativo.cargo.permissoes;
  const podeTriar = temPermissao(perms, "pedidos.triar");
  const gestao = temPermissao(perms, "tarefas.concluir_qualquer");

  const supabase = await criarClienteServidor();
  const { data: pedidoBd } = await supabase
    .from("pedidos")
    .select(
      "id, numero, cliente_id, contrato_id, titulo, briefing, objetivo, origem, prioridade, complexidade, mes_referencia, estado, prazo_prometido, triagem_responsavel_id, prazo_triagem",
    )
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!pedidoBd) notFound();
  const pedido = pedidoBd as Pedido;

  const [
    { data: cliente },
    { data: pecasBd },
    { data: formatos },
    { data: cargos },
  ] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("id", pedido.cliente_id)
      .single(),
    supabase
      .from("pecas")
      .select(
        "id, titulo, formato_id, plataforma, data_publicacao, status, excedente, rodadas_ajuste_usadas",
      )
      .eq("pedido_id", id)
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .order("titulo"),
    supabase
      .from("formatos")
      .select("id, nome, servico_id")
      .is("excluido_em", null)
      .order("ordem")
      .order("nome"),
    supabase
      .from("cargos")
      .select("id, nome, tipo, permissoes")
      .eq("agencia_id", ativo.agencia.id),
  ]);
  const pecas = (pecasBd ?? []) as Peca[];
  const { data: tarefasBd } = pecas.length
    ? await supabase
        .from("tarefas")
        .select(
          "id, peca_id, ordem, titulo, tipo, entrega, cargo_id, pessoa_id, prazo, status, motivo_devolucao, devolucoes",
        )
        .in(
          "peca_id",
          pecas.map((p) => p.id),
        )
        .order("ordem")
    : { data: [] };
  const tarefas = (tarefasBd ?? []) as Tarefa[];
  const { data: versoesBd } = pecas.length
    ? await supabase
        .from("versoes")
        .select(
          "id, peca_id, tarefa_id, numero, nome, tamanho, observacao, estado, comentario_decisao, decidida_pela_equipe, criado_em",
        )
        .in(
          "peca_id",
          pecas.map((p) => p.id),
        )
        .is("excluido_em", null)
        .order("numero", { ascending: false })
    : { data: [] };
  const versoes = (versoesBd ?? []) as Versao[];
  const { data: briefingsBd } = pecas.length
    ? await supabase
        .from("peca_briefings")
        .select(
          "peca_id, objetivo, publico, mensagem_principal, chamada_acao, referencias, observacoes, conteudo",
        )
        .in(
          "peca_id",
          pecas.map((p) => p.id),
        )
        .is("excluido_em", null)
    : { data: [] };
  const { data: refsBd } = await supabase
    .from("referencias")
    .select("id, pedido_id, peca_id, tipo, titulo, url, tamanho, criado_em")
    .eq("pedido_id", id)
    .is("excluido_em", null)
    .order("criado_em");
  const referencias = (refsBd ?? []) as Referencia[];
  const briefingDe = new Map(
    (briefingsBd ?? []).map((b) => [b.peca_id as string, b as BriefingPeca]),
  );

  // contratos ativos e serviços/formatos, só para a triagem
  let contratos: { id: string; titulo: string }[] = [];
  let servicos: {
    id: string;
    nome: string;
    formatos: { id: string; nome: string }[];
  }[] = [];
  if (pedido.estado === "triagem" && podeTriar) {
    const [{ data: c }, { data: s }] = await Promise.all([
      supabase
        .from("contratos")
        .select("id, titulo")
        .eq("cliente_id", pedido.cliente_id)
        .eq("status", "ativo")
        .is("excluido_em", null)
        .order("titulo"),
      supabase
        .from("servicos")
        .select("id, nome")
        .is("excluido_em", null)
        .eq("ativo", true)
        .order("ordem")
        .order("nome"),
    ]);
    contratos = (c ?? []) as typeof contratos;
    servicos = (s ?? []).map((sv) => ({
      id: sv.id as string,
      nome: sv.nome as string,
      formatos: (formatos ?? [])
        .filter((f) => f.servico_id === sv.id)
        .map((f) => ({ id: f.id as string, nome: f.nome as string })),
    }));
  }
  const { data: contrato } = pedido.contrato_id
    ? await supabase
        .from("contratos")
        .select("id, titulo")
        .eq("id", pedido.contrato_id)
        .maybeSingle()
    : { data: null };

  // quem pode receber tarefa deste cliente: equipe do cliente, responsável e quem vê todos os clientes
  const [membrosEquipe, { data: vinculos }, { data: clienteFicha }] =
    await Promise.all([
      carregarMembrosEquipe(ativo.agencia.id),
      supabase
        .from("cliente_equipe")
        .select("pessoa_id")
        .eq("cliente_id", pedido.cliente_id)
        .is("excluido_em", null),
      supabase
        .from("clientes")
        .select("responsavel_id, rodadas_ajuste")
        .eq("id", pedido.cliente_id)
        .maybeSingle(),
    ]);
  const naEquipe = new Set((vinculos ?? []).map((v) => v.pessoa_id as string));
  let pessoaResponsavel: string | null = null;
  if (clienteFicha?.responsavel_id) {
    const { data: m } = await supabase
      .from("membros")
      .select("pessoa_id")
      .eq("id", clienteFicha.responsavel_id)
      .maybeSingle();
    pessoaResponsavel = (m?.pessoa_id as string) ?? null;
  }
  const equipe = membrosEquipe
    .filter(
      (m) =>
        m.ve_todos ||
        naEquipe.has(m.pessoa_id) ||
        m.pessoa_id === pessoaResponsavel,
    )
    .map((m) => ({
      id: m.pessoa_id,
      cargo_id: m.cargo_id,
      nome: m.nome,
      gestao:
        (cargos as { id: string; permissoes?: string[] }[] | null)
          ?.find((c) => c.id === m.cargo_id)
          ?.permissoes?.includes("tarefas.concluir_qualquer") ?? false,
    }));
  const nomeDe = (pessoaId: string) =>
    membrosEquipe.find((m) => m.pessoa_id === pessoaId)?.nome;

  const hoje = hojeIso();
  // a etapa só conclui quando entrega o que promete (o banco confere de novo)
  const faltaDaTarefa = (t: Tarefa) =>
    faltaEntregar(
      t.entrega,
      briefingDe.get(t.peca_id) ?? null,
      versoes.some((v) => v.tarefa_id === t.id && v.estado === "interna"),
    );
  const fase = faseDoCliente(
    pedido.estado,
    pecas.map((p) => p.status),
  );
  const aberto = pedido.estado === "triagem" || pedido.estado === "em_producao";

  const podeConcluir = (t: Tarefa) => {
    if (t.status !== "em_andamento") return false;
    // com versão aguardando, quem decide é o cliente (ou a gestão, na versão)
    if (
      t.tipo === "aprovacao_cliente" &&
      versoes.some((v) => v.peca_id === t.peca_id && v.estado === "enviada")
    )
      return false;
    if (gestao) return true;
    if (t.tipo === "aprovacao_cliente") return false;
    return t.pessoa_id
      ? t.pessoa_id === pessoa.id
      : t.cargo_id === ativo.cargo.id;
  };

  // quem escreve o briefing (atendimento ou gestão) e o conteúdo (cargo da etapa ou gestão)
  const aberta = (p: Peca) =>
    p.status !== "cancelada" &&
    p.status !== "concluida" &&
    pedido.estado === "em_producao";
  const editaBriefing = (p: Peca) =>
    aberta(p) &&
    (gestao ||
      podeTriar ||
      tarefas.some(
        (t) =>
          t.peca_id === p.id &&
          t.entrega === "briefing" &&
          t.cargo_id === ativo.cargo.id,
      ));
  const editaConteudo = (p: Peca) =>
    aberta(p) &&
    (gestao ||
      tarefas.some(
        (t) =>
          t.peca_id === p.id &&
          t.entrega === "conteudo" &&
          t.cargo_id === ativo.cargo.id,
      ));

  return (
    <>
      <Link
        href="/pedidos"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Pedidos
      </Link>

      <header className="-mt-2 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            <span className="mr-2 text-muted-foreground">#{pedido.numero}</span>
            {pedido.titulo}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <Link
              href={`/clientes/${pedido.cliente_id}`}
              className="font-medium text-foreground hover:underline"
            >
              {cliente?.nome}
            </Link>
            {contrato && (
              <>
                {" · contrato "}
                <Link
                  href={`/clientes/${pedido.cliente_id}/contratos`}
                  className="hover:underline"
                >
                  {contrato.titulo}
                </Link>
              </>
            )}
            {` · prioridade ${PRIORIDADE[pedido.prioridade].toLowerCase()}`}
            {pedido.complexidade && ` · ${COMPLEXIDADE[pedido.complexidade]}`}
            {pedido.prazo_prometido &&
              ` · prazo prometido ${dataBr(pedido.prazo_prometido)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium",
              COR_ESTADO_PEDIDO[pedido.estado],
            )}
          >
            {ESTADO_PEDIDO[pedido.estado]}
          </span>
          <span className="text-xs text-muted-foreground">
            O cliente vê: {ROTULO_FASE[fase]}
          </span>
        </div>
      </header>

      {(pedido.briefing || pedido.objetivo) && (
        <section
          aria-label="Briefing"
          className="rounded-xl border bg-card p-5"
        >
          {pedido.objetivo && (
            <p className="mb-3 text-sm">
              <strong>Objetivo:</strong> {pedido.objetivo}
            </p>
          )}
          {pedido.briefing && (
            <p className="text-sm whitespace-pre-wrap">{pedido.briefing}</p>
          )}
        </section>
      )}

      {(pedido.estado === "triagem" || pedido.estado === "em_producao") && (
        <section
          aria-label="Referências do pedido"
          className="rounded-xl border bg-card p-5"
        >
          <PainelReferencias
            pedidoId={pedido.id}
            itens={referencias.filter((r) => r.peca_id === null)}
            podeAdicionar
            titulo="Referências do pedido"
            vazio="Nenhum link ou arquivo de referência neste pedido."
          />
        </section>
      )}

      {pedido.estado === "triagem" && (
        <p className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm text-blue-900">
          <strong>Tarefa: triar este pedido.</strong>{" "}
          {pedido.triagem_responsavel_id
            ? `Com ${nomeDe(pedido.triagem_responsavel_id) ?? "o atendimento"}`
            : "Sem responsável: quem tem a triagem pega"}
          {pedido.prazo_triagem && `, até ${dataBr(pedido.prazo_triagem)}`}.
        </p>
      )}

      {pedido.estado === "triagem" && podeTriar && (
        <section
          aria-labelledby="t-triagem"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-triagem" className="mb-1 text-base font-semibold">
            Triagem
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Escolha o contrato e as peças. Cada peça reserva franquia e já nasce
            com as tarefas do formato.
          </p>
          <Triagem
            pedidoId={pedido.id}
            contratos={contratos}
            servicos={servicos}
            linkContratos={`/clientes/${pedido.cliente_id}/contratos`}
          />
        </section>
      )}
      {pedido.estado === "triagem" && !podeTriar && (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">
          Este pedido está aguardando a triagem do atendimento.
        </p>
      )}

      {pecas.map((peca) => {
        const doItem = tarefas.filter((t) => t.peca_id === peca.id);
        const formato = formatos?.find((f) => f.id === peca.formato_id)?.nome;
        const dasVersoes = versoes.filter((v) => v.peca_id === peca.id);
        const rodadas = textoRodadas(
          peca.rodadas_ajuste_usadas,
          clienteFicha?.rodadas_ajuste ?? 2,
        );
        const recebeVersao =
          peca.status !== "cancelada" &&
          peca.status !== "concluida" &&
          pedido.estado === "em_producao";
        const emAndamento = doItem.filter((t) => t.status === "em_andamento");
        const ativas = doItem.filter((t) => t.status !== "cancelada");
        const feitas = ativas.filter((t) => t.status === "concluida").length;
        const atual = emAndamento[0];
        const refsDaPeca = referencias.filter((r) => r.peca_id === peca.id);
        const linha = (t: Tarefa) => {
          const sit =
            t.status === "concluida" || t.status === "cancelada"
              ? "proxima"
              : situacaoDoPrazo(t.prazo, hoje);
          const candidatos = equipe.filter(
            (m) => m.cargo_id === t.cargo_id || m.gestao,
          );
          return (
            <li
              key={t.id}
              className={cn(
                "flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-2.5 text-sm last:border-0",
                t.status === "cancelada" && "opacity-50",
              )}
            >
              <span className="w-6 text-xs text-muted-foreground">
                {t.ordem}
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <div
                  className={cn(
                    "font-medium",
                    t.status === "concluida" &&
                      "text-muted-foreground line-through",
                  )}
                >
                  {t.titulo}
                </div>
                <div className="text-xs text-muted-foreground">
                  {TIPO_TAREFA[t.tipo]}
                  {t.cargo_id &&
                    ` · ${cargos?.find((c) => c.id === t.cargo_id)?.nome ?? ""}`}
                </div>
                {t.motivo_devolucao && t.status === "em_andamento" && (
                  <p className="mt-1 rounded-md bg-orange-50 px-2 py-1 text-xs text-orange-800">
                    <strong>Devolvida:</strong> {t.motivo_devolucao}
                  </p>
                )}
                {podeConcluir(t) && faltaDaTarefa(t) && (
                  <p className="mt-1 text-xs text-amber-800">
                    Para concluir:{" "}
                    {faltaDaTarefa(t)?.replace(/\.$/, "").toLowerCase()}.
                  </p>
                )}
              </div>
              {t.tipo !== "aprovacao_cliente" &&
              t.status !== "concluida" &&
              t.status !== "cancelada" &&
              podeTriar ? (
                <FormAcao
                  acao={atribuirTarefa}
                  className="flex items-center gap-1.5"
                >
                  <input type="hidden" name="pedido_id" value={pedido.id} />
                  <input type="hidden" name="id" value={t.id} />
                  <label htmlFor={`resp-${t.id}`} className="sr-only">
                    Responsável por {t.titulo}
                  </label>
                  <select
                    id={`resp-${t.id}`}
                    name="pessoa_id"
                    defaultValue={t.pessoa_id ?? ""}
                    className={cn(seletor, "h-8 w-40 text-xs")}
                  >
                    <option value="">Sem responsável</option>
                    {candidatos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                  <BotaoEnviar variante="ghost" className="h-8">
                    OK
                  </BotaoEnviar>
                </FormAcao>
              ) : (
                <span className="w-40 truncate text-xs text-muted-foreground">
                  {t.pessoa_id
                    ? (nomeDe(t.pessoa_id) ?? "—")
                    : t.tipo === "aprovacao_cliente"
                      ? "Cliente"
                      : "—"}
                </span>
              )}
              <span
                className={cn(
                  "w-24 text-xs",
                  sit === "atrasada" && "font-semibold text-destructive",
                  sit === "hoje" && "font-semibold text-amber-800",
                  sit !== "atrasada" &&
                    sit !== "hoje" &&
                    "text-muted-foreground",
                )}
              >
                {t.prazo ? dataBr(t.prazo) : "sem prazo"}
                {sit === "atrasada" && " · atrasada"}
                {sit === "hoje" && " · hoje"}
              </span>
              <span className="w-24 text-xs text-muted-foreground">
                {STATUS_TAREFA[t.status]}
              </span>
              <div className="flex w-36 items-center gap-1.5">
                {podeConcluir(t) && (
                  <FormAcao acao={concluirTarefa}>
                    <input type="hidden" name="pedido_id" value={pedido.id} />
                    <input type="hidden" name="id" value={t.id} />
                    <BotaoEnviar
                      variante="outline"
                      className="h-8"
                      disabled={Boolean(faltaDaTarefa(t))}
                      title={faltaDaTarefa(t) ?? undefined}
                    >
                      <Check className="size-3.5" />{" "}
                      {t.tipo === "aprovacao_interna" ? "Aprovar" : "Concluir"}
                    </BotaoEnviar>
                  </FormAcao>
                )}
                {podeConcluir(t) &&
                  t.tipo === "aprovacao_interna" &&
                  doItem.some(
                    (x) => x.tipo === "trabalho" && x.ordem < t.ordem,
                  ) && (
                    <Devolver
                      pedidoId={pedido.id}
                      tarefaId={t.id}
                      peca={peca.titulo}
                    />
                  )}
              </div>
              {t.entrega === "arquivo" &&
                t.status === "em_andamento" &&
                podeConcluir(t) && (
                  <div className="basis-full rounded-lg border border-dashed bg-muted/30 px-3 py-2.5 pl-10">
                    <p className="mb-2 text-xs text-muted-foreground">
                      Envie aqui o arquivo da peça. Ele fica como versão interna
                      e só vai para o cliente depois da aprovação interna.
                    </p>
                    <EnviarVersao
                      pedidoId={pedido.id}
                      pecaId={peca.id}
                      peca={peca.titulo}
                    />
                  </div>
                )}
            </li>
          );
        };
        return (
          <section
            key={peca.id}
            id={`peca-${peca.id}`}
            aria-label={peca.titulo}
            className="scroll-mt-4 overflow-hidden rounded-xl border bg-card"
          >
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{peca.titulo}</h2>
                <p className="text-xs text-muted-foreground">
                  {[
                    formato,
                    peca.plataforma,
                    peca.data_publicacao &&
                      `publica em ${dataBr(peca.data_publicacao)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {peca.excedente && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                  Excedente autorizado
                </span>
              )}
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium",
                  COR_STATUS_PECA[peca.status],
                )}
              >
                {STATUS_PECA[peca.status]}
              </span>
              {podeTriar &&
                peca.status !== "cancelada" &&
                peca.status !== "concluida" && (
                  <FormAcao acao={cancelarPeca}>
                    <input type="hidden" name="pedido_id" value={pedido.id} />
                    <input type="hidden" name="id" value={peca.id} />
                    <button
                      type="submit"
                      aria-label={`Cancelar ${peca.titulo}`}
                      title="Cancelar peça (devolve a franquia)"
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </FormAcao>
                )}
            </header>
            {ativas.length > 0 && (
              <div className="border-b px-5 py-3">
                <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium">
                    {atual
                      ? `Etapa atual: ${atual.titulo}`
                      : feitas === ativas.length
                        ? "Todas as etapas concluídas"
                        : "Aguardando"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {feitas} de {ativas.length} etapas
                    {atual &&
                      (atual.pessoa_id
                        ? ` · com ${nomeDe(atual.pessoa_id) ?? "—"}`
                        : atual.tipo === "aprovacao_cliente"
                          ? " · com o cliente"
                          : atual.cargo_id
                            ? ` · ${cargos?.find((c) => c.id === atual.cargo_id)?.nome ?? ""}`
                            : "")}
                  </span>
                </div>
                <ol
                  className="flex gap-1"
                  aria-label={`Progresso de ${peca.titulo}`}
                >
                  {ativas.map((t) => (
                    <li
                      key={t.id}
                      title={`${t.ordem}. ${t.titulo} — ${STATUS_TAREFA[t.status]}`}
                      className={cn(
                        "h-1.5 flex-1 rounded-full",
                        t.status === "concluida"
                          ? "bg-primary"
                          : t.status === "em_andamento"
                            ? "bg-amber-400"
                            : "bg-muted",
                      )}
                    >
                      <span className="sr-only">
                        {t.titulo}: {STATUS_TAREFA[t.status]}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {(doItem.some(
              (t) => t.entrega === "briefing" || t.entrega === "conteudo",
            ) ||
              briefingDe.has(peca.id) ||
              refsDaPeca.length > 0) && (
              <BriefingDaPeca
                pedidoId={pedido.id}
                pecaId={peca.id}
                peca={peca.titulo}
                briefing={briefingDe.get(peca.id) ?? null}
                doPedido={{
                  objetivo: pedido.objetivo,
                  briefing: pedido.briefing,
                }}
                podeEditarBriefing={editaBriefing(peca)}
                podeEditarConteudo={editaConteudo(peca)}
                briefingEmAndamento={
                  doItem.some(
                    (t) =>
                      t.entrega === "briefing" && t.status === "em_andamento",
                  ) && editaBriefing(peca)
                }
                conteudoEmAndamento={
                  doItem.some(
                    (t) =>
                      t.entrega === "conteudo" && t.status === "em_andamento",
                  ) && editaConteudo(peca)
                }
                mostrarConteudo={
                  doItem.some((t) => t.entrega === "conteudo") ||
                  Boolean(briefingDe.get(peca.id)?.conteudo)
                }
                referencias={
                  <PainelReferencias
                    pedidoId={pedido.id}
                    pecaId={peca.id}
                    itens={refsDaPeca}
                    podeAdicionar={aberta(peca)}
                    titulo="Referências da peça"
                    vazio="Nenhum link ou arquivo de referência nesta peça."
                  />
                }
              />
            )}
            <ol>
              {emAndamento.map(linha)}
              {!doItem.length && (
                <li className="px-5 py-4 text-sm text-muted-foreground">
                  Este formato não tem tarefas cadastradas.
                </li>
              )}
              {doItem.length > 0 && !emAndamento.length && (
                <li className="px-5 py-3 text-sm text-muted-foreground">
                  {doItem.every(
                    (t) => t.status === "concluida" || t.status === "cancelada",
                  )
                    ? "Todas as etapas foram encerradas."
                    : "Nenhuma etapa em andamento agora."}
                </li>
              )}
            </ol>
            {doItem.length > 1 && (
              <details className="border-t">
                <summary className="cursor-pointer px-5 py-2.5 text-sm text-muted-foreground hover:text-foreground">
                  Ver todas as etapas ({doItem.length})
                </summary>
                <ol className="border-t">{doItem.map(linha)}</ol>
              </details>
            )}
            {(dasVersoes.length > 0 ||
              (recebeVersao &&
                !doItem.some(
                  (t) => t.entrega === "arquivo" && t.status !== "cancelada",
                ))) && (
              <div className="border-t bg-muted/30 px-5 py-3.5">
                <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-sm font-semibold">Versões</h3>
                  {rodadas && (
                    <span className="text-xs text-muted-foreground">
                      {rodadas}
                    </span>
                  )}
                </div>
                {dasVersoes.length > 0 && (
                  <ul className="mb-3 flex flex-col gap-2">
                    {dasVersoes.map((v) => (
                      <li
                        key={v.id}
                        className="rounded-lg border bg-card px-3 py-2 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-semibold">V{v.numero}</span>
                          <a
                            href={`/pedidos/${pedido.id}/versoes/${v.id}`}
                            className="inline-flex min-w-0 items-center gap-1 truncate text-primary hover:underline"
                          >
                            <Download className="size-3.5 shrink-0" />
                            <span className="truncate">{v.nome}</span>
                          </a>
                          <span className="text-xs text-muted-foreground">
                            {[
                              tamanhoLegivel(v.tamanho),
                              dataBr(v.criado_em.slice(0, 10)),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          <span
                            className={cn(
                              "ml-auto rounded-full px-2 py-0.5 text-xs font-medium",
                              COR_ESTADO_VERSAO[v.estado],
                            )}
                          >
                            {ESTADO_VERSAO[v.estado]}
                          </span>
                          {v.estado === "interna" && (
                            <FormAcao acao={descartarVersao}>
                              <input
                                type="hidden"
                                name="pedido_id"
                                value={pedido.id}
                              />
                              <input type="hidden" name="id" value={v.id} />
                              <button
                                type="submit"
                                aria-label={`Descartar V${v.numero} de ${peca.titulo}`}
                                title="Descartar versão"
                                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </FormAcao>
                          )}
                        </div>
                        {v.observacao && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {v.observacao}
                          </p>
                        )}
                        {v.comentario_decisao && (
                          <p className="mt-1 rounded-md bg-muted px-2 py-1 text-xs">
                            <strong>
                              {v.decidida_pela_equipe
                                ? "Decidido pela equipe, em nome do cliente:"
                                : "Cliente:"}
                            </strong>{" "}
                            {v.comentario_decisao}
                          </p>
                        )}
                        {v.estado === "enviada" && gestao && (
                          <DecidirVersao
                            pedidoId={pedido.id}
                            versaoId={v.id}
                            rotulo={`V${v.numero} de ${peca.titulo}`}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {recebeVersao &&
                  !doItem.some(
                    (t) => t.entrega === "arquivo" && t.status !== "cancelada",
                  ) && (
                    <EnviarVersao
                      pedidoId={pedido.id}
                      pecaId={peca.id}
                      peca={peca.titulo}
                    />
                  )}
              </div>
            )}
          </section>
        );
      })}

      {podeTriar && aberto && (
        <details className="rounded-xl border bg-card">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">
            Editar pedido ou cancelar
          </summary>
          <div className="flex flex-col gap-5 border-t p-5">
            <FormAcao
              acao={salvarPedido}
              mostrarOk
              className="flex flex-col gap-4"
            >
              <input type="hidden" name="id" value={pedido.id} />
              <CamposPedido p={pedido} prefixo="ed" />
              <div>
                <BotaoEnviar variante="outline">Salvar pedido</BotaoEnviar>
              </div>
            </FormAcao>
            <FormAcao
              acao={cancelarPedido}
              className="flex flex-wrap items-center gap-3 border-t pt-4"
            >
              <input type="hidden" name="id" value={pedido.id} />
              <BotaoEnviar variante="destructive">Cancelar pedido</BotaoEnviar>
              <span className="text-xs text-muted-foreground">
                As peças abertas são canceladas e a franquia reservada volta
                para o contrato.
              </span>
            </FormAcao>
          </div>
        </details>
      )}
    </>
  );
}
