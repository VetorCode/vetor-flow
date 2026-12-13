import "server-only";
import { datasNoPeriodo, type DataComemorativa } from "@/lib/feriados";
import { hojeIso, STATUS_PECA } from "@/lib/pedidos";
import {
  blocoLigado,
  calcularMagicNumber,
  inicioDoMes,
  calcularGargalos,
  diasEntre,
  type Gargalo,
  normalizarBlocos,
  perfilDasPermissoes,
  type Blocos,
  type FiltrosPainel,
  type Perfil,
  type Sinal,
} from "@/lib/painel";
import type { Permissao } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

const ETAPAS = [
  "em_producao",
  "revisao_interna",
  "aprovacao_cliente",
  "em_ajuste",
  "aprovada",
] as const;

export type Painel = {
  perfil: Perfil;
  ligado: Record<string, boolean>;
  sinais: Sinal[];
  magic: {
    total: number;
    anterior: number;
    clientes: { clienteId: string; cliente: string; total: number }[];
  };
  andamento: LinhaAndamento[];
  gargalos: Gargalo[];
  carga: { pessoa: string; abertas: number; atrasadas: number }[];
  fluxo: { status: string; rotulo: string; total: number }[];
  devolucoes: {
    clienteId: string;
    cliente: string;
    rodadas: number;
    pecas: number;
  }[];
  datas: {
    id: string;
    clienteId: string;
    cliente: string;
    titulo: string;
    data: string;
  }[];
};

export type LinhaAndamento = {
  id: string;
  etapa: string;
  cliente: string;
  clienteId: string;
  peca: string;
  pedidoId: string | null;
  pecaId: string | null;
  responsavel: string;
  prazo: string | null;
  atrasada: boolean;
  dias: number;
};

function maisDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lê o painel com o token de quem pediu: o RLS já limita tudo aos clientes dessa pessoa. */
export async function carregarPainel(
  agenciaId: string,
  permissoes: readonly Permissao[],
  filtros: FiltrosPainel,
): Promise<Painel> {
  const supabase = await criarClienteServidor();
  const perfil = perfilDasPermissoes(permissoes);
  const { data: cfg } = await supabase
    .from("painel_configuracoes")
    .select("blocos")
    .eq("agencia_id", agenciaId)
    .is("excluido_em", null)
    .maybeSingle();
  const blocos: Blocos = normalizarBlocos(cfg?.blocos);
  const ligado = Object.fromEntries(
    (
      [
        "atencao",
        "diagnostico",
        "magic",
        "andamento",
        "gargalo",
        "carga",
        "fluxo",
        "devolucoes",
        "datas",
      ] as const
    ).map((c) => [c, blocoLigado(blocos, perfil, c)]),
  );
  const hoje = hojeIso();

  const magicBruto = ligado.magic ? await carregarMagic(hoje, filtros) : null;
  const precisaAndamento = ligado.andamento || ligado.gargalo;
  const [sinais, andamentoBruto, carga, fluxo, devolucoes, datas] =
    await Promise.all([
      ligado.atencao || ligado.diagnostico
        ? supabase
            .rpc("sinais_dos_clientes")
            .then((r) => (r.data ?? []) as Sinal[])
        : Promise.resolve([] as Sinal[]),
      precisaAndamento
        ? carregarAndamento(agenciaId, hoje, filtros)
        : Promise.resolve({
            linhas: [] as LinhaAndamento[],
            gargalos: [] as Gargalo[],
          }),
      ligado.carga
        ? carregarCarga(agenciaId, hoje, filtros)
        : Promise.resolve([]),
      ligado.fluxo ? carregarFluxo(agenciaId, filtros) : Promise.resolve([]),
      ligado.devolucoes
        ? carregarDevolucoes(agenciaId, hoje, filtros)
        : Promise.resolve([]),
      ligado.datas ? carregarDatas(hoje, filtros) : Promise.resolve([]),
    ]);
  return {
    perfil,
    ligado,
    sinais,
    magic: magicBruto ?? { total: 0, anterior: 0, clientes: [] },
    andamento: ligado.andamento ? andamentoBruto.linhas : [],
    gargalos: ligado.gargalo ? andamentoBruto.gargalos : [],
    carga,
    fluxo,
    devolucoes,
    datas,
  };
}

/** Tarefas em andamento (etapa, com quem, desde quando) e o gargalo por etapa. */
async function carregarAndamento(
  agenciaId: string,
  hoje: string,
  f: FiltrosPainel,
) {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("tarefas")
    .select(
      "id, titulo, tipo, prazo, iniciada_em, pessoa_id, cliente_id, peca_id",
    )
    .eq("agencia_id", agenciaId)
    .eq("status", "em_andamento")
    .is("excluido_em", null)
    .order("iniciada_em", { nullsFirst: false })
    .limit(500);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  const { data } = await q;
  const tarefas = (data ?? []) as {
    id: string;
    titulo: string;
    tipo: string;
    prazo: string | null;
    iniciada_em: string | null;
    pessoa_id: string | null;
    cliente_id: string;
    peca_id: string | null;
  }[];
  const gargalos = calcularGargalos(
    tarefas.map((t) => ({
      etapa: t.titulo,
      tipo: t.tipo,
      prazo: t.prazo,
      iniciada_em: t.iniciada_em,
      pessoa_id: t.pessoa_id,
    })),
    hoje,
  );
  if (!tarefas.length) return { linhas: [] as LinhaAndamento[], gargalos };

  const pessoaIds = [
    ...new Set(tarefas.map((t) => t.pessoa_id).filter((x): x is string => !!x)),
  ];
  const clienteIds = [...new Set(tarefas.map((t) => t.cliente_id))];
  const pecaIds = [
    ...new Set(tarefas.map((t) => t.peca_id).filter((x): x is string => !!x)),
  ];
  const [{ data: pessoas }, { data: clientes }, { data: pecas }] =
    await Promise.all([
      pessoaIds.length
        ? supabase.from("pessoas").select("id, nome").in("id", pessoaIds)
        : Promise.resolve({ data: [] as { id: string; nome: string }[] }),
      supabase.from("clientes").select("id, nome").in("id", clienteIds),
      pecaIds.length
        ? supabase
            .from("pecas")
            .select("id, titulo, pedido_id")
            .in("id", pecaIds)
        : Promise.resolve({
            data: [] as { id: string; titulo: string; pedido_id: string }[],
          }),
    ]);
  const nomePessoa = new Map(
    (pessoas ?? []).map((p) => [p.id as string, p.nome as string]),
  );
  const nomeCliente = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  const peca = new Map(
    (pecas ?? []).map((p) => [
      p.id as string,
      p as { titulo: string; pedido_id: string },
    ]),
  );

  const linhas: LinhaAndamento[] = tarefas.map((t) => ({
    id: t.id,
    etapa: t.titulo,
    cliente: nomeCliente.get(t.cliente_id) ?? "Cliente",
    clienteId: t.cliente_id,
    peca: (t.peca_id && peca.get(t.peca_id)?.titulo) || "",
    pedidoId: (t.peca_id && peca.get(t.peca_id)?.pedido_id) || null,
    pecaId: t.peca_id,
    responsavel:
      t.tipo === "aprovacao_cliente"
        ? "Cliente"
        : t.pessoa_id
          ? (nomePessoa.get(t.pessoa_id) ?? "Pessoa")
          : "Sem dono (fila do cargo)",
    prazo: t.prazo,
    atrasada: !!t.prazo && t.prazo < hoje,
    dias: diasEntre(t.iniciada_em, hoje),
  }));
  // atrasadas primeiro, depois as paradas há mais tempo
  linhas.sort(
    (a, b) => Number(b.atrasada) - Number(a.atrasada) || b.dias - a.dias,
  );
  return { linhas: linhas.slice(0, 40), gargalos };
}

async function carregarCarga(
  agenciaId: string,
  hoje: string,
  f: FiltrosPainel,
) {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("tarefas")
    .select("pessoa_id, prazo")
    .eq("agencia_id", agenciaId)
    .in("status", ["pendente", "em_andamento"])
    .neq("tipo", "aprovacao_cliente")
    .is("excluido_em", null)
    .limit(2000);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  const { data } = await q;
  const por = new Map<string | null, { abertas: number; atrasadas: number }>();
  for (const t of data ?? []) {
    const k = (t.pessoa_id as string | null) ?? null;
    const x = por.get(k) ?? { abertas: 0, atrasadas: 0 };
    x.abertas++;
    if (t.prazo && (t.prazo as string) < hoje) x.atrasadas++;
    por.set(k, x);
  }
  const ids = [...por.keys()].filter((k): k is string => !!k);
  const { data: pessoas } = ids.length
    ? await supabase.from("pessoas").select("id, nome").in("id", ids)
    : { data: [] as { id: string; nome: string }[] };
  const nomes = new Map(
    (pessoas ?? []).map((p) => [p.id as string, p.nome as string]),
  );
  return [...por.entries()]
    .map(([k, v]) => ({
      pessoa: k ? (nomes.get(k) ?? "Pessoa") : "Sem dono (fila do cargo)",
      ...v,
    }))
    .sort((a, b) => b.atrasadas - a.atrasadas || b.abertas - a.abertas);
}

async function carregarFluxo(agenciaId: string, f: FiltrosPainel) {
  const supabase = await criarClienteServidor();
  return Promise.all(
    ETAPAS.map(async (status) => {
      let q = supabase
        .from("pecas")
        .select("id", { count: "exact", head: true })
        .eq("agencia_id", agenciaId)
        .eq("status", status)
        .is("excluido_em", null);
      if (f.cliente) q = q.eq("cliente_id", f.cliente);
      const { count } = await q;
      return { status, rotulo: STATUS_PECA[status], total: count ?? 0 };
    }),
  );
}

async function carregarDevolucoes(
  agenciaId: string,
  hoje: string,
  f: FiltrosPainel,
) {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("pecas")
    .select("cliente_id, rodadas_ajuste_usadas")
    .eq("agencia_id", agenciaId)
    .gt("rodadas_ajuste_usadas", 0)
    .gte("atualizado_em", `${maisDias(hoje, -f.dias)}T00:00:00Z`)
    .neq("status", "cancelada")
    .is("excluido_em", null)
    .limit(2000);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  const { data } = await q;
  const por = new Map<string, { rodadas: number; pecas: number }>();
  for (const p of data ?? []) {
    const k = p.cliente_id as string;
    const x = por.get(k) ?? { rodadas: 0, pecas: 0 };
    x.rodadas += p.rodadas_ajuste_usadas as number;
    x.pecas++;
    por.set(k, x);
  }
  const ids = [...por.keys()];
  const { data: clientes } = ids.length
    ? await supabase.from("clientes").select("id, nome").in("id", ids)
    : { data: [] as { id: string; nome: string }[] };
  const nomes = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  return [...por.entries()]
    .map(([clienteId, v]) => ({
      clienteId,
      cliente: nomes.get(clienteId) ?? "Cliente",
      ...v,
    }))
    .sort((a, b) => b.rodadas - a.rodadas)
    .slice(0, 8);
}

async function carregarDatas(hoje: string, f: FiltrosPainel) {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("datas_comemorativas")
    .select("id, cliente_id, titulo, dia, mes, ano, antecedencia_dias")
    .is("excluido_em", null)
    .limit(1000);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  const { data } = await q;
  const nesta = datasNoPeriodo(
    (data ?? []) as (DataComemorativa & { cliente_id: string })[],
    hoje,
    maisDias(hoje, f.dias),
  );
  if (!nesta.length) return [];
  const ids = [...new Set(nesta.map((d) => d.cliente_id))];
  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, nome")
    .in("id", ids);
  const nomes = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  return nesta
    .map((d) => ({
      id: d.id,
      clienteId: d.cliente_id,
      cliente: nomes.get(d.cliente_id) ?? "Cliente",
      titulo: d.titulo,
      data: d.data,
    }))
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, 10);
}

/** Posts aprovados neste mês e no anterior (versões aprovadas, peças distintas), sob o RLS de quem pediu. */
async function carregarMagic(hoje: string, f: FiltrosPainel) {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("versoes")
    .select("peca_id, cliente_id, decidida_em")
    .eq("estado", "aprovada")
    .gte("decidida_em", `${inicioDoMes(hoje, -1)}T00:00:00-03:00`)
    .is("excluido_em", null)
    .limit(5000);
  if (f.cliente) q = q.eq("cliente_id", f.cliente);
  const { data } = await q;
  const r = calcularMagicNumber(
    (
      (data ?? []) as {
        peca_id: string;
        cliente_id: string;
        decidida_em: string | null;
      }[]
    )
      .filter((x) => x.decidida_em)
      .map((x) => ({ ...x, decidida_em: x.decidida_em as string })),
    hoje,
  );
  const ids = r.porCliente.slice(0, 8).map((c) => c.clienteId);
  const { data: clientes } = ids.length
    ? await supabase.from("clientes").select("id, nome").in("id", ids)
    : { data: [] as { id: string; nome: string }[] };
  const nomes = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  return {
    total: r.total,
    anterior: r.anterior,
    clientes: r.porCliente
      .slice(0, 8)
      .map((c) => ({ ...c, cliente: nomes.get(c.clienteId) ?? "Cliente" })),
  };
}
