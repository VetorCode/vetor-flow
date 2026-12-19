import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { MenuPedido } from "@/components/menu-pedido";
import { obterSessao } from "@/lib/sessao";
import { cancelarPedido, excluirPedido } from "./actions";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import {
  diaDaSolicitacao,
  COR_ESTADO_PEDIDO,
  ESTADO_PEDIDO,
  PRIORIDADE,
  hojeIso,
  type EstadoPedido,
  type Prioridade,
} from "@/lib/pedidos";
import { dataBr } from "@/lib/contratos";
import { areaDaEtapa } from "@/lib/etapas";
import { TipoPecaTag } from "@/components/tipo-peca-tag";
import {
  grupoDoTipo,
  ordenarTipos,
  ROTULO_TIPO_DO_FORMATO,
  type TipoDoFormato,
  type TipoPeca,
} from "@/lib/tipos-peca";
import { cn } from "@/lib/utils";
import { carregarMembrosEquipe } from "../clientes/dados";

export const metadata: Metadata = { title: "Pedidos" };

const FILTROS = [
  { chave: "abertos", rotulo: "Abertos", estados: ["triagem", "em_producao"] },
  { chave: "triagem", rotulo: "Triagem", estados: ["triagem"] },
  { chave: "producao", rotulo: "Em produção", estados: ["em_producao"] },
  { chave: "concluidos", rotulo: "Concluídos", estados: ["concluido"] },
  { chave: "cancelados", rotulo: "Cancelados", estados: ["cancelado"] },
] as const;

type Linha = {
  id: string;
  numero: number;
  cliente_id: string;
  titulo: string;
  estado: EstadoPedido;
  prioridade: Prioridade;
  prazo_prometido: string | null;
  prazo_sugerido: string | null;
  criado_em: string;
  triagem_responsavel_id: string | null;
  tipos_solicitados: TipoPeca[];
  tipo_outro: string | null;
};

export default async function PedidosPage({
  searchParams,
}: PageProps<"/pedidos">) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const podeCriar = temPermissao(ativo.cargo.permissoes, "pedidos.criar");
  const podeTriar = temPermissao(ativo.cargo.permissoes, "pedidos.triar");
  const gerencia = temPermissao(ativo.cargo.permissoes, "configuracoes.editar");
  const {
    filtro: filtroBruto,
    cliente: clienteBruto,
    tipo: tipoBruto,
  } = await searchParams;
  const tipoFiltro =
    typeof tipoBruto === "string" && tipoBruto in ROTULO_TIPO_DO_FORMATO
      ? (tipoBruto as TipoDoFormato)
      : null;
  const filtro = FILTROS.find((f) => f.chave === filtroBruto) ?? FILTROS[0];
  const cliente =
    typeof clienteBruto === "string" && /^[0-9a-f-]{36}$/i.test(clienteBruto)
      ? clienteBruto
      : await clienteEmFoco();

  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("pedidos")
    .select(
      "id, numero, cliente_id, titulo, estado, prioridade, prazo_prometido, prazo_sugerido, criado_em, triagem_responsavel_id, tipos_solicitados, tipo_outro",
    )
    .eq("agencia_id", ativo.agencia.id)
    .is("excluido_em", null)
    .in("estado", [...filtro.estados])
    .order("numero", { ascending: false })
    .limit(200);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  const [{ data: pedidosBd }, { data: clientes }] = await Promise.all([
    consulta,
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("nome"),
  ]);
  const todos = (pedidosBd ?? []) as Linha[];
  const { data: pecas } = todos.length
    ? await supabase
        .from("pecas")
        .select("id, pedido_id, status, tipo")
        .in(
          "pedido_id",
          todos.map((p) => p.id),
        )
        .is("excluido_em", null)
    : { data: [] };
  /** Tipos do pedido: o que o atendimento confirmou nas peças ou, antes da triagem, o que o cliente pediu. */
  const tiposDe = (p: Linha): TipoPeca[] => {
    const daspecas = (pecas ?? [])
      .filter((x) => x.pedido_id === p.id)
      .map((x) => x.tipo as TipoPeca);
    return ordenarTipos(
      daspecas.length ? daspecas : (p.tipos_solicitados ?? []),
    );
  };
  const pedidos = tipoFiltro
    ? todos.filter((p) => tiposDe(p).some((t) => grupoDoTipo(t) === tipoFiltro))
    : todos;
  // onde cada pedido está agora: a etapa em andamento de cada peça e com quem
  const { data: andamentoBd } = pecas?.length
    ? await supabase
        .from("tarefas")
        .select("peca_id, tipo, entrega, cargo_id, pessoa_id, prazo")
        .in(
          "peca_id",
          pecas.map((x) => x.id),
        )
        .eq("status", "em_andamento")
        .is("excluido_em", null)
    : { data: [] };
  const [membros, { data: cargos }] = await Promise.all([
    carregarMembrosEquipe(ativo.agencia.id),
    supabase
      .from("cargos")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id),
  ]);
  const hoje = hojeIso();
  const TAG =
    "rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase";
  /** Tags de situação do pedido: área da etapa atual, atraso, cliente, ajuste, prioridade. */
  const tagsDe = (p: Linha): { texto: string; classe: string }[] => {
    const tags: { texto: string; classe: string }[] = [];
    const doPedido = (pecas ?? []).filter((x) => x.pedido_id === p.id);
    const ids = new Set(doPedido.map((x) => x.id));
    const agora = (andamentoBd ?? []).filter((t) =>
      ids.has(t.peca_id as string),
    );
    const areas = [
      ...new Set(
        agora.map((t) =>
          areaDaEtapa(
            t.tipo as "trabalho" | "aprovacao_interna" | "aprovacao_cliente",
            t.entrega as string,
            cargos?.find((c) => c.id === t.cargo_id)?.nome as
              string | undefined,
          ),
        ),
      ),
    ];
    for (const a of areas.slice(0, 3))
      tags.push({ texto: a, classe: "bg-slate-800 text-white" });
    if (areas.length > 3)
      tags.push({
        texto: `+${areas.length - 3}`,
        classe: "bg-slate-200 text-slate-700",
      });
    if (p.estado === "em_producao") {
      if (doPedido.some((x) => x.status === "aprovacao_cliente"))
        tags.push({
          texto: "Aguardando cliente",
          classe: "bg-amber-100 text-amber-800",
        });
      if (doPedido.some((x) => x.status === "em_ajuste"))
        tags.push({
          texto: "Em ajuste",
          classe: "bg-orange-100 text-orange-700",
        });
      if (agora.some((t) => t.prazo && (t.prazo as string) < hoje))
        tags.push({ texto: "Atrasado", classe: "bg-red-100 text-red-700" });
      else if (p.prazo_prometido && p.prazo_prometido < hoje)
        tags.push({
          texto: "Prazo vencido",
          classe: "bg-red-100 text-red-700",
        });
    }
    if (p.prioridade === "urgente" || p.prioridade === "alta")
      tags.push({
        texto: PRIORIDADE[p.prioridade],
        classe: "bg-red-50 text-red-700",
      });
    return tags;
  };
  const ondeEsta = (p: Linha): string[] => {
    if (p.estado === "triagem") {
      const quem = membros.find(
        (m) => m.pessoa_id === p.triagem_responsavel_id,
      )?.nome;
      return [`Triagem${quem ? ` · ${quem}` : " · sem responsável"}`];
    }
    const idsPecas = new Set(
      (pecas ?? []).filter((x) => x.pedido_id === p.id).map((x) => x.id),
    );
    const rotulos = (andamentoBd ?? [])
      .filter((t) => idsPecas.has(t.peca_id as string))
      .map((t) => {
        const cargo = cargos?.find((c) => c.id === t.cargo_id)?.nome as
          string | undefined;
        const area = areaDaEtapa(
          t.tipo as "trabalho" | "aprovacao_interna" | "aprovacao_cliente",
          t.entrega as string,
          cargo,
        );
        if (t.tipo === "aprovacao_cliente") return area;
        const quem = membros.find((m) => m.pessoa_id === t.pessoa_id)?.nome;
        return `${area}${quem ? ` · ${quem}` : ""}`;
      });
    return [...new Set(rotulos)];
  };

  const href = (f: string, c: string | null, t: string | null = tipoFiltro) =>
    `/pedidos?filtro=${f}${c ? `&cliente=${c}` : ""}${t ? `&tipo=${t}` : ""}`;

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Pedidos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O que está entrando, em produção e entregue, de todos os clientes.
          </p>
        </div>
        {podeCriar && (
          <Link
            href={
              cliente ? `/pedidos/novo?cliente=${cliente}` : "/pedidos/novo"
            }
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" /> Novo pedido
          </Link>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Filtrar por estado"
          className="flex flex-1 flex-wrap gap-1"
        >
          {FILTROS.map((f) => (
            <Link
              key={f.chave}
              href={href(f.chave, cliente)}
              aria-current={f.chave === filtro.chave ? "page" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm",
                f.chave === filtro.chave
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f.rotulo}
            </Link>
          ))}
        </nav>
        <form action="/pedidos" className="flex items-center gap-2">
          <input type="hidden" name="filtro" value={filtro.chave} />
          {tipoFiltro && <input type="hidden" name="tipo" value={tipoFiltro} />}
          <label htmlFor="cliente" className="sr-only">
            Cliente
          </label>
          <select
            id="cliente"
            name="cliente"
            defaultValue={cliente ?? ""}
            className={cn(seletor, "h-9 w-56")}
          >
            <option value="">Todos os clientes</option>
            {(clientes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-9 rounded-md border px-3 text-sm font-semibold hover:bg-muted"
          >
            Filtrar
          </button>
        </form>
      </div>

      <nav
        aria-label="Filtrar por tipo de peça"
        className="flex flex-wrap gap-1.5"
      >
        <Link
          href={href(filtro.chave, cliente, null)}
          aria-current={!tipoFiltro ? "page" : undefined}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium",
            !tipoFiltro
              ? "border-primary bg-primary text-primary-foreground"
              : "hover:bg-muted",
          )}
        >
          Todos os tipos
        </Link>
        {(Object.keys(ROTULO_TIPO_DO_FORMATO) as TipoDoFormato[]).map((t) => (
          <Link
            key={t}
            href={href(filtro.chave, cliente, t)}
            aria-current={tipoFiltro === t ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              tipoFiltro === t
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            {ROTULO_TIPO_DO_FORMATO[t]}
          </Link>
        ))}
      </nav>

      <section
        aria-label="Pedidos"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <ul>
          {pedidos.map((p) => {
            const doPedido = (pecas ?? []).filter((x) => x.pedido_id === p.id);
            const feitas = doPedido.filter(
              (x) => x.status === "concluida",
            ).length;
            const validas = doPedido.filter(
              (x) => x.status !== "cancelada",
            ).length;
            return (
              <li key={p.id} className="relative border-b last:border-0">
                <Link
                  href={`/pedidos/${p.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3.5 pr-16 pl-5 hover:bg-muted/50"
                >
                  <span className="w-12 text-sm font-semibold text-muted-foreground">
                    #{p.numero}
                  </span>
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="truncate font-medium">{p.titulo}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {clientes?.find((c) => c.id === p.cliente_id)?.nome ??
                        "—"}
                      {` · solicitado ${dataBr(diaDaSolicitacao(p.criado_em))}`}
                      {p.prazo_sugerido &&
                        ` · cliente pediu ${dataBr(p.prazo_sugerido)}`}
                      {p.prazo_prometido &&
                        ` · entrega ${dataBr(p.prazo_prometido)}`}
                    </div>
                    {tiposDe(p).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {tiposDe(p).map((t) => (
                          <TipoPecaTag
                            key={t}
                            tipo={t}
                            rotulo={
                              t === "outros" && p.tipo_outro
                                ? `Outro: ${p.tipo_outro}`
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    )}
                    {ondeEsta(p).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ondeEsta(p)
                          .slice(0, 4)
                          .map((r) => (
                            <span
                              key={r}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {r}
                            </span>
                          ))}
                        {ondeEsta(p).length > 4 && (
                          <span className="text-[11px] text-muted-foreground">
                            +{ondeEsta(p).length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <span className="text-xs text-muted-foreground">
                    {validas ? `${feitas}/${validas} peças` : "sem peças"}
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-1.5">
                    {tagsDe(p).map((t) => (
                      <span key={t.texto} className={cn(TAG, t.classe)}>
                        {t.texto}
                      </span>
                    ))}
                    <span className={cn(TAG, COR_ESTADO_PEDIDO[p.estado])}>
                      {ESTADO_PEDIDO[p.estado]}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
                <div className="absolute inset-y-0 right-3 flex items-center">
                  <MenuPedido
                    pedidoId={p.id}
                    titulo={p.titulo}
                    podeCancelar={
                      podeTriar &&
                      (p.estado === "triagem" || p.estado === "em_producao")
                    }
                    podeExcluir={gerencia && p.estado === "cancelado"}
                    cancelar={cancelarPedido}
                    excluir={excluirPedido}
                  />
                </div>
              </li>
            );
          })}
          {!pedidos.length && (
            <li className="px-5 py-8 text-center text-sm text-muted-foreground">
              Nenhum pedido{" "}
              {filtro.chave === "abertos" ? "aberto" : "neste filtro"}.
              {podeCriar && filtro.chave === "abertos"
                ? " Crie o primeiro com o botão acima."
                : ""}
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
