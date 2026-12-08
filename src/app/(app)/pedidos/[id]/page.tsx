import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Trash2 } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { atribuirTarefa, cancelarPeca, cancelarPedido, concluirTarefa, salvarPedido } from "../actions";
import { CamposPedido, type PedidoForm } from "../campos";
import { Triagem } from "./triagem";

export const metadata: Metadata = { title: "Pedido" };

type Pedido = PedidoForm & {
  id: string;
  numero: number;
  cliente_id: string;
  contrato_id: string | null;
  estado: EstadoPedido;
  origem: string;
};
type Peca = {
  id: string;
  titulo: string;
  formato_id: string;
  plataforma: string | null;
  data_publicacao: string | null;
  status: StatusPeca;
  excedente: boolean;
};
type Tarefa = {
  id: string;
  peca_id: string;
  ordem: number;
  titulo: string;
  tipo: keyof typeof TIPO_TAREFA;
  cargo_id: string | null;
  pessoa_id: string | null;
  prazo: string | null;
  status: StatusTarefa;
};

export default async function PedidoPage({ params }: PageProps<"/pedidos/[id]">) {
  const { id } = await params;
  const { pessoa, ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = ativo.cargo.permissoes;
  const podeTriar = temPermissao(perms, "pedidos.triar");
  const gestao = temPermissao(perms, "tarefas.concluir_qualquer");

  const supabase = await criarClienteServidor();
  const { data: pedidoBd } = await supabase
    .from("pedidos")
    .select("id, numero, cliente_id, contrato_id, titulo, briefing, objetivo, origem, prioridade, complexidade, mes_referencia, estado, prazo_prometido")
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!pedidoBd) notFound();
  const pedido = pedidoBd as Pedido;

  const [{ data: cliente }, { data: pecasBd }, { data: formatos }, { data: cargos }] = await Promise.all([
    supabase.from("clientes").select("id, nome").eq("id", pedido.cliente_id).single(),
    supabase
      .from("pecas")
      .select("id, titulo, formato_id, plataforma, data_publicacao, status, excedente")
      .eq("pedido_id", id)
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .order("titulo"),
    supabase.from("formatos").select("id, nome, servico_id").is("excluido_em", null).order("ordem").order("nome"),
    supabase.from("cargos").select("id, nome, tipo").eq("agencia_id", ativo.agencia.id),
  ]);
  const pecas = (pecasBd ?? []) as Peca[];
  const { data: tarefasBd } = pecas.length
    ? await supabase
        .from("tarefas")
        .select("id, peca_id, ordem, titulo, tipo, cargo_id, pessoa_id, prazo, status")
        .in("peca_id", pecas.map((p) => p.id))
        .order("ordem")
    : { data: [] };
  const tarefas = (tarefasBd ?? []) as Tarefa[];

  // contratos ativos e serviços/formatos, só para a triagem
  let contratos: { id: string; titulo: string }[] = [];
  let servicos: { id: string; nome: string; formatos: { id: string; nome: string }[] }[] = [];
  if (pedido.estado === "triagem" && podeTriar) {
    const [{ data: c }, { data: s }] = await Promise.all([
      supabase.from("contratos").select("id, titulo").eq("cliente_id", pedido.cliente_id).eq("status", "ativo").is("excluido_em", null).order("titulo"),
      supabase.from("servicos").select("id, nome").is("excluido_em", null).eq("ativo", true).order("ordem").order("nome"),
    ]);
    contratos = (c ?? []) as typeof contratos;
    servicos = (s ?? []).map((sv) => ({
      id: sv.id as string,
      nome: sv.nome as string,
      formatos: (formatos ?? []).filter((f) => f.servico_id === sv.id).map((f) => ({ id: f.id as string, nome: f.nome as string })),
    }));
  }
  const { data: contrato } = pedido.contrato_id
    ? await supabase.from("contratos").select("id, titulo").eq("id", pedido.contrato_id).maybeSingle()
    : { data: null };

  // equipe (para atribuir): membros ativos com cargo de equipe
  const { data: membros } = await supabase
    .from("membros")
    .select("pessoa_id, cargo_id")
    .eq("agencia_id", ativo.agencia.id)
    .eq("ativo", true)
    .is("excluido_em", null);
  const idsEquipe = (membros ?? []).filter((m) => cargos?.find((c) => c.id === m.cargo_id)?.tipo === "equipe");
  const { data: pessoas } = idsEquipe.length
    ? await supabase.from("pessoas").select("id, nome").in("id", idsEquipe.map((m) => m.pessoa_id))
    : { data: [] };
  const equipe = idsEquipe.map((m) => ({
    id: m.pessoa_id as string,
    cargo_id: m.cargo_id as string,
    nome: (pessoas?.find((p) => p.id === m.pessoa_id)?.nome as string) ?? "",
    gestao: temPermissao(
      (cargos as { id: string; permissoes?: string[] }[] | null)?.find((c) => c.id === m.cargo_id)?.permissoes as never,
      "tarefas.concluir_qualquer",
    ),
  }));

  const hoje = hojeIso();
  const fase = faseDoCliente(pedido.estado, pecas.map((p) => p.status));
  const aberto = pedido.estado === "triagem" || pedido.estado === "em_producao";

  const podeConcluir = (t: Tarefa) => {
    if (t.status !== "em_andamento") return false;
    if (gestao) return true;
    if (t.tipo === "aprovacao_cliente") return false;
    return t.pessoa_id ? t.pessoa_id === pessoa.id : t.cargo_id === ativo.cargo.id;
  };

  return (
    <>
      <Link href="/pedidos" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Pedidos
      </Link>

      <header className="-mt-2 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            <span className="mr-2 text-muted-foreground">#{pedido.numero}</span>
            {pedido.titulo}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <Link href={`/clientes/${pedido.cliente_id}`} className="font-medium text-foreground hover:underline">
              {cliente?.nome}
            </Link>
            {contrato && (
              <>
                {" · contrato "}
                <Link href={`/clientes/${pedido.cliente_id}/contratos`} className="hover:underline">
                  {contrato.titulo}
                </Link>
              </>
            )}
            {` · prioridade ${PRIORIDADE[pedido.prioridade].toLowerCase()}`}
            {pedido.complexidade && ` · ${COMPLEXIDADE[pedido.complexidade]}`}
            {pedido.prazo_prometido && ` · prazo prometido ${dataBr(pedido.prazo_prometido)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", COR_ESTADO_PEDIDO[pedido.estado])}>{ESTADO_PEDIDO[pedido.estado]}</span>
          <span className="text-xs text-muted-foreground">O cliente vê: {ROTULO_FASE[fase]}</span>
        </div>
      </header>

      {(pedido.briefing || pedido.objetivo) && (
        <section aria-label="Briefing" className="rounded-xl border bg-card p-5">
          {pedido.objetivo && (
            <p className="mb-3 text-sm">
              <strong>Objetivo:</strong> {pedido.objetivo}
            </p>
          )}
          {pedido.briefing && <p className="text-sm whitespace-pre-wrap">{pedido.briefing}</p>}
        </section>
      )}

      {pedido.estado === "triagem" && podeTriar && (
        <section aria-labelledby="t-triagem" className="rounded-xl border bg-card p-5">
          <h2 id="t-triagem" className="mb-1 text-base font-semibold">
            Triagem
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Escolha o contrato e as peças. Cada peça reserva franquia e já nasce com as tarefas do formato.
          </p>
          <Triagem pedidoId={pedido.id} contratos={contratos} servicos={servicos} linkContratos={`/clientes/${pedido.cliente_id}/contratos`} />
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
        return (
          <section key={peca.id} aria-label={peca.titulo} className="overflow-hidden rounded-xl border bg-card">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{peca.titulo}</h2>
                <p className="text-xs text-muted-foreground">
                  {[formato, peca.plataforma, peca.data_publicacao && `publica em ${dataBr(peca.data_publicacao)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {peca.excedente && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">Excedente autorizado</span>}
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", COR_STATUS_PECA[peca.status])}>{STATUS_PECA[peca.status]}</span>
              {podeTriar && peca.status !== "cancelada" && peca.status !== "concluida" && (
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
            <ol>
              {doItem.map((t) => {
                const sit = t.status === "concluida" || t.status === "cancelada" ? "proxima" : situacaoDoPrazo(t.prazo, hoje);
                const candidatos = equipe.filter((m) => m.cargo_id === t.cargo_id || m.gestao);
                return (
                  <li key={t.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-2.5 text-sm last:border-0", t.status === "cancelada" && "opacity-50")}>
                    <span className="w-6 text-xs text-muted-foreground">{t.ordem}</span>
                    <div className="min-w-0 flex-1 basis-48">
                      <div className={cn("font-medium", t.status === "concluida" && "text-muted-foreground line-through")}>{t.titulo}</div>
                      <div className="text-xs text-muted-foreground">
                        {TIPO_TAREFA[t.tipo]}
                        {t.cargo_id && ` · ${cargos?.find((c) => c.id === t.cargo_id)?.nome ?? ""}`}
                      </div>
                    </div>
                    {t.tipo !== "aprovacao_cliente" && t.status !== "concluida" && t.status !== "cancelada" && podeTriar ? (
                      <FormAcao acao={atribuirTarefa} className="flex items-center gap-1.5">
                        <input type="hidden" name="pedido_id" value={pedido.id} />
                        <input type="hidden" name="id" value={t.id} />
                        <label htmlFor={`resp-${t.id}`} className="sr-only">
                          Responsável por {t.titulo}
                        </label>
                        <select id={`resp-${t.id}`} name="pessoa_id" defaultValue={t.pessoa_id ?? ""} className={cn(seletor, "h-8 w-40 text-xs")}>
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
                        {t.pessoa_id ? equipe.find((m) => m.id === t.pessoa_id)?.nome : t.tipo === "aprovacao_cliente" ? "Cliente" : "—"}
                      </span>
                    )}
                    <span
                      className={cn(
                        "w-24 text-xs",
                        sit === "atrasada" && "font-semibold text-destructive",
                        sit === "hoje" && "font-semibold text-amber-800",
                        sit !== "atrasada" && sit !== "hoje" && "text-muted-foreground",
                      )}
                    >
                      {t.prazo ? dataBr(t.prazo) : "sem prazo"}
                      {sit === "atrasada" && " · atrasada"}
                      {sit === "hoje" && " · hoje"}
                    </span>
                    <span className="w-24 text-xs text-muted-foreground">{STATUS_TAREFA[t.status]}</span>
                    <div className="w-24">
                      {podeConcluir(t) && (
                        <FormAcao acao={concluirTarefa}>
                          <input type="hidden" name="pedido_id" value={pedido.id} />
                          <input type="hidden" name="id" value={t.id} />
                          <BotaoEnviar variante="outline" className="h-8">
                            <Check className="size-3.5" /> Concluir
                          </BotaoEnviar>
                        </FormAcao>
                      )}
                    </div>
                  </li>
                );
              })}
              {!doItem.length && <li className="px-5 py-4 text-sm text-muted-foreground">Este formato não tem tarefas cadastradas.</li>}
            </ol>
          </section>
        );
      })}

      {podeTriar && aberto && (
        <details className="rounded-xl border bg-card">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">Editar pedido ou cancelar</summary>
          <div className="flex flex-col gap-5 border-t p-5">
            <FormAcao acao={salvarPedido} mostrarOk className="flex flex-col gap-4">
              <input type="hidden" name="id" value={pedido.id} />
              <CamposPedido p={pedido} prefixo="ed" />
              <div>
                <BotaoEnviar variante="outline">Salvar pedido</BotaoEnviar>
              </div>
            </FormAcao>
            <FormAcao acao={cancelarPedido} className="flex flex-wrap items-center gap-3 border-t pt-4">
              <input type="hidden" name="id" value={pedido.id} />
              <BotaoEnviar variante="destructive">Cancelar pedido</BotaoEnviar>
              <span className="text-xs text-muted-foreground">As peças abertas são canceladas e a franquia reservada volta para o contrato.</span>
            </FormAcao>
          </div>
        </details>
      )}
    </>
  );
}
