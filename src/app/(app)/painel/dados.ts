import "server-only";
import { datasNoPeriodo, type DataComemorativa } from "@/lib/feriados";
import { hojeIso, STATUS_PECA } from "@/lib/pedidos";
import {
  blocoLigado,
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
        "carga",
        "fluxo",
        "devolucoes",
        "datas",
      ] as const
    ).map((c) => [c, blocoLigado(blocos, perfil, c)]),
  );
  const hoje = hojeIso();

  const [sinais, carga, fluxo, devolucoes, datas] = await Promise.all([
    ligado.atencao || ligado.diagnostico
      ? supabase
          .rpc("sinais_dos_clientes")
          .then((r) => (r.data ?? []) as Sinal[])
      : Promise.resolve([] as Sinal[]),
    ligado.carga
      ? carregarCarga(agenciaId, hoje, filtros)
      : Promise.resolve([]),
    ligado.fluxo ? carregarFluxo(agenciaId, filtros) : Promise.resolve([]),
    ligado.devolucoes
      ? carregarDevolucoes(agenciaId, hoje, filtros)
      : Promise.resolve([]),
    ligado.datas ? carregarDatas(hoje, filtros) : Promise.resolve([]),
  ]);
  return { perfil, ligado, sinais, carga, fluxo, devolucoes, datas };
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
