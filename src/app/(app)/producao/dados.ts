import "server-only";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import {
  hojeIso,
  situacaoDoPrazo,
  type Prioridade,
  type SituacaoPrazo,
  type StatusPeca,
} from "@/lib/pedidos";
import { colunasDoKanban, gradeDoMes, type Filtros } from "@/lib/producao";
import { limitesDoBimestre, limitesDoSemestre } from "@/lib/planejamento";
import type { TipoPeca } from "@/lib/tipos-peca";
import { carregarMembrosEquipe } from "../clientes/dados";

export type PecaProducao = {
  id: string;
  titulo: string;
  tipo: TipoPeca;
  status: StatusPeca;
  excedente: boolean;
  plataforma: string | null;
  dataPublicacao: string | null;
  pedidoId: string;
  pedidoNumero: number;
  pedidoTitulo: string;
  prioridade: Prioridade;
  clienteId: string;
  cliente: string;
  formato: string;
  /** Etapa em andamento (título da tarefa atual); "Concluída" ou "Cancelada" quando não há. */
  etapa: string;
  etapaTipo: "trabalho" | "aprovacao_interna" | "aprovacao_cliente" | null;
  etapaPrazo: string | null;
  situacao: SituacaoPrazo;
  responsavelId: string | null;
  responsavel: string | null;
  motivoDevolucao: string | null;
  temaId: string | null;
  tema: string | null;
  temaCor: string | null;
  frente: string | null;
};

const LIMITE = 500;

/** Divide a lista em lotes para não estourar o tamanho do endereço da consulta. */
function lotes<T>(itens: T[], tamanho = 80) {
  const r: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho)
    r.push(itens.slice(i, i + tamanho));
  return r;
}

export async function carregarProducao(f: Filtros, mesVisivel: string) {
  const { pessoa, ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  const supabase = await criarClienteServidor();
  const agencia = ativo.agencia.id;
  const hoje = hojeIso();

  // tipo de demanda: só os formatos do serviço escolhido
  let idsDoServico: string[] | null = null;
  if (f.servico) {
    const { data: doServico } = await supabase
      .from("formatos")
      .select("id")
      .eq("agencia_id", agencia)
      .eq("servico_id", f.servico)
      .is("excluido_em", null);
    idsDoServico = (doServico ?? []).map((x) => x.id as string);
  }

  let consulta = supabase
    .from("pecas")
    .select(
      "id, titulo, tipo, status, excedente, plataforma, data_publicacao, pedido_id, cliente_id, formato_id, tema_id",
    )
    .eq("agencia_id", agencia)
    .is("excluido_em", null)
    .order("data_publicacao", { ascending: true, nullsFirst: false })
    .order("titulo")
    .limit(LIMITE);

  if (f.status === "concluidas") consulta = consulta.eq("status", "concluida");
  else if (f.status === "todas") consulta = consulta.neq("status", "cancelada");
  else consulta = consulta.not("status", "in", "(concluida,cancelada)");
  if (f.cliente) consulta = consulta.eq("cliente_id", f.cliente);
  if (f.formato) consulta = consulta.eq("formato_id", f.formato);
  if (idsDoServico)
    consulta = idsDoServico.length
      ? consulta.in("formato_id", idsDoServico)
      : consulta.eq("id", "00000000-0000-0000-0000-000000000000");
  if (f.tema) consulta = consulta.eq("tema_id", f.tema);
  if (f.plataforma) consulta = consulta.eq("plataforma", f.plataforma);
  if (f.marca) consulta = consulta.eq("marca_id", f.marca);
  if (f.tipo)
    consulta =
      f.tipo === "design"
        ? consulta.in("tipo", [
            "design_digital",
            "design_impresso",
            "design_ambos",
          ])
        : consulta.eq("tipo", f.tipo);
  if (f.q)
    consulta = consulta.ilike("titulo", `%${f.q.replace(/[\\%_]/g, "\\$&")}%`);

  // datas: no calendário por publicação, só o mês na tela (mais as peças sem data); na tabela, o mês escolhido
  if (f.bimestre || f.semestre) {
    const { inicio, fim } = f.bimestre
      ? limitesDoBimestre(f.bimestre)
      : limitesDoSemestre(f.semestre!);
    consulta = consulta
      .gte("data_publicacao", inicio)
      .lte("data_publicacao", fim);
  } else if (f.vista === "calendario" && f.cal === "pub") {
    const semanas = gradeDoMes(mesVisivel);
    const de = semanas[0][0].data;
    const ate = semanas[semanas.length - 1][6].data;
    consulta = consulta.or(
      `data_publicacao.is.null,and(data_publicacao.gte.${de},data_publicacao.lte.${ate})`,
    );
  } else if (f.vista === "tabela" && f.mes) {
    const [a, m] = f.mes.split("-").map(Number);
    const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    consulta = consulta
      .gte("data_publicacao", `${f.mes}-01`)
      .lte("data_publicacao", ultimo);
  }

  const [
    { data: pecasBd },
    { data: clientes },
    { data: formatos },
    { data: etapasConfig },
    { data: temasBd },
    membros,
    { data: marcasBd },
  ] = await Promise.all([
    consulta,
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("formatos")
      .select("id, nome")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("ordem")
      .order("nome"),
    supabase
      .from("formato_tarefas")
      .select("titulo, ordem")
      .eq("agencia_id", agencia)
      .is("excluido_em", null),
    supabase
      .from("temas_editoriais")
      .select("id, nome, frente, cor, cliente_id")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("frente")
      .order("ordem"),
    carregarMembrosEquipe(agencia),
    supabase
      .from("marcas")
      .select("id, nome, cliente_id")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome")
      .limit(500),
  ]);
  const temas = new Map((temasBd ?? []).map((t) => [t.id as string, t]));
  const pecas = pecasBd ?? [];

  const pedidoIds = [...new Set(pecas.map((p) => p.pedido_id as string))];
  const [pedidosLotes, tarefasBd] = await Promise.all([
    Promise.all(
      lotes(pedidoIds).map((ids) =>
        supabase
          .from("pedidos")
          .select("id, numero, titulo, prioridade")
          .in("id", ids)
          .then((r) => r.data ?? []),
      ),
    ),
    // etapa atual de cada peça aberta: a tarefa em andamento (RLS já limita aos clientes da equipe)
    supabase
      .from("tarefas")
      .select(
        "peca_id, titulo, tipo, prazo, pessoa_id, cargo_id, motivo_devolucao",
      )
      .eq("agencia_id", agencia)
      .eq("status", "em_andamento")
      .is("excluido_em", null)
      .limit(2000)
      .then((r) => r.data ?? []),
  ]);
  const pedidos = new Map(pedidosLotes.flat().map((p) => [p.id as string, p]));
  const atuais = new Map(tarefasBd.map((t) => [t.peca_id as string, t]));
  const nomeCliente = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  const nomeFormato = new Map(
    (formatos ?? []).map((x) => [x.id as string, x.nome as string]),
  );
  const nomePessoa = new Map(membros.map((m) => [m.pessoa_id, m.nome]));

  let lista: PecaProducao[] = pecas.map((p) => {
    const t = atuais.get(p.id as string);
    const pedido = pedidos.get(p.pedido_id as string);
    const status = p.status as StatusPeca;
    const etapa = t
      ? (t.titulo as string)
      : status === "cancelada"
        ? "Cancelada"
        : "Concluída";
    const responsavelId = (t?.pessoa_id as string | null) ?? null;
    return {
      id: p.id as string,
      titulo: p.titulo as string,
      tipo: p.tipo as TipoPeca,
      status,
      excedente: p.excedente as boolean,
      plataforma: (p.plataforma as string | null) ?? null,
      dataPublicacao: (p.data_publicacao as string | null) ?? null,
      pedidoId: p.pedido_id as string,
      pedidoNumero: (pedido?.numero as number) ?? 0,
      pedidoTitulo: (pedido?.titulo as string) ?? "",
      prioridade: ((pedido?.prioridade as Prioridade) ??
        "normal") as Prioridade,
      clienteId: p.cliente_id as string,
      cliente: nomeCliente.get(p.cliente_id as string) ?? "—",
      formato: nomeFormato.get(p.formato_id as string) ?? "—",
      etapa,
      etapaTipo: (t?.tipo as PecaProducao["etapaTipo"]) ?? null,
      etapaPrazo: (t?.prazo as string | null) ?? null,
      situacao: t
        ? situacaoDoPrazo((t.prazo as string | null) ?? null, hoje)
        : "sem_prazo",
      responsavelId,
      responsavel: responsavelId
        ? (nomePessoa.get(responsavelId) ?? "—")
        : t?.tipo === "aprovacao_cliente"
          ? "Cliente"
          : null,
      motivoDevolucao: (t?.motivo_devolucao as string | null) ?? null,
      temaId: (p.tema_id as string | null) ?? null,
      tema:
        (temas.get(p.tema_id as string)?.nome as string | undefined) ?? null,
      temaCor:
        (temas.get(p.tema_id as string)?.cor as string | undefined) ?? null,
      frente:
        (temas.get(p.tema_id as string)?.frente as string | undefined) ?? null,
    };
  });

  // filtros que dependem da etapa atual ou do pedido
  if (f.status === "atrasadas")
    lista = lista.filter((p) => p.situacao === "atrasada");
  if (f.etapa) lista = lista.filter((p) => p.etapa === f.etapa);
  if (f.prioridade) lista = lista.filter((p) => p.prioridade === f.prioridade);
  if (f.responsavel === "sem")
    lista = lista.filter(
      (p) =>
        !p.responsavelId &&
        p.etapaTipo !== "aprovacao_cliente" &&
        p.etapaTipo !== null,
    );
  else if (f.responsavel === "eu") {
    lista = lista.filter((p) => {
      const t = atuais.get(p.id);
      return (
        !!t &&
        (t.pessoa_id === pessoa.id ||
          (!t.pessoa_id &&
            t.cargo_id === ativo.cargo.id &&
            p.etapaTipo !== "aprovacao_cliente"))
      );
    });
  } else if (f.responsavel)
    lista = lista.filter((p) => p.responsavelId === f.responsavel);

  const etapasEmUso = lista
    .map((p) => p.etapa)
    .filter((e) => e !== "Concluída" && e !== "Cancelada");
  const colunas = colunasDoKanban(
    (etapasConfig ?? []).map((e) => ({
      titulo: e.titulo as string,
      ordem: e.ordem as number,
    })),
    etapasEmUso,
  );
  // etapas para o filtro: as do fluxo, mais as antigas ainda em uso
  const todasEtapas = colunasDoKanban(
    (etapasConfig ?? []).map((e) => ({
      titulo: e.titulo as string,
      ordem: e.ordem as number,
    })),
    [...atuais.values()].map((t) => t.titulo as string),
  );

  return {
    pecas: lista,
    colunas,
    todasEtapas,
    clientes: (clientes ?? []) as { id: string; nome: string }[],
    formatos: (formatos ?? []) as { id: string; nome: string }[],
    temas: (temasBd ?? []) as {
      id: string;
      nome: string;
      frente: string;
      cor: string | null;
      cliente_id: string;
    }[],
    membros,
    marcas: (marcasBd ?? []) as {
      id: string;
      nome: string;
      cliente_id: string;
    }[],
    limiteAtingido: pecas.length >= LIMITE,
    hoje,
    euId: pessoa.id,
  };
}
