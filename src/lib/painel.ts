import { temPermissao, type Permissao } from "@/lib/permissoes";

export const PERFIS = ["gestor", "atendimento", "equipe"] as const;
export type Perfil = (typeof PERFIS)[number];

export const ROTULO_PERFIL: Record<Perfil, string> = {
  gestor: "Gestão",
  atendimento: "Atendimento",
  equipe: "Equipe de produção",
};

export type ChaveBloco =
  | "atencao"
  | "diagnostico"
  | "magic"
  | "andamento"
  | "gargalo"
  | "carga"
  | "fluxo"
  | "devolucoes"
  | "datas";

export const BLOCOS: {
  chave: ChaveBloco;
  rotulo: string;
  descricao: string;
  perfis: readonly Perfil[];
}[] = [
  {
    chave: "atencao",
    rotulo: "Atenção agora",
    descricao:
      "Alertas de atraso, refação e espera, do mais grave ao mais leve.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "diagnostico",
    rotulo: "Saúde das parcerias",
    descricao:
      "Risco de ruído por cliente e o que fazer para proteger a parceria.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "magic",
    rotulo: "Magic Number: posts aprovados no mês",
    descricao:
      "Quantos posts os clientes aprovaram neste mês, comparado ao mês passado e por cliente.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "andamento",
    rotulo: "Tarefas em andamento",
    descricao:
      "Cada tarefa em andamento: em que etapa está, com quem e desde quando.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "gargalo",
    rotulo: "Onde a produção está parada",
    descricao:
      "Etapas com mais tarefas acumuladas, atrasadas ou sem dono, e há quantos dias.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "carga",
    rotulo: "Carga da equipe",
    descricao: "Tarefas em aberto e atrasadas por pessoa.",
    perfis: ["gestor"],
  },
  {
    chave: "fluxo",
    rotulo: "Peças por etapa",
    descricao: "Quantas peças estão em cada etapa agora.",
    perfis: ["gestor", "atendimento", "equipe"],
  },
  {
    chave: "devolucoes",
    rotulo: "Refações e devoluções",
    descricao: "Rodadas de ajuste dos últimos 30 dias, por cliente.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "datas",
    rotulo: "Próximas datas",
    descricao: "Datas comemorativas dos clientes nos próximos 30 dias.",
    perfis: ["gestor", "atendimento", "equipe"],
  },
];

export type Blocos = Partial<
  Record<Perfil, Partial<Record<ChaveBloco, boolean>>>
>;

/** Quem tem poder de gestão vê o painel da gestão; quem tria vê o do atendimento; o resto, o da equipe. */
export function perfilDasPermissoes(
  permissoes: readonly Permissao[] | null | undefined,
): Perfil {
  if (
    temPermissao(permissoes, "configuracoes.editar") ||
    temPermissao(permissoes, "relatorios.ver") ||
    temPermissao(permissoes, "clientes.ver_todos")
  )
    return "gestor";
  if (temPermissao(permissoes, "pedidos.triar")) return "atendimento";
  return "equipe";
}

/** Bloco ligado: o que não foi desligado na configuração fica ligado. */
export function blocoLigado(
  blocos: Blocos | null | undefined,
  perfil: Perfil,
  chave: ChaveBloco,
): boolean {
  const def = BLOCOS.find((b) => b.chave === chave);
  if (!def?.perfis.includes(perfil)) return false;
  return blocos?.[perfil]?.[chave] !== false;
}

/** Aceita só perfis e blocos conhecidos, com valor verdadeiro ou falso. */
export function normalizarBlocos(entrada: unknown): Blocos {
  const saida: Blocos = {};
  if (!entrada || typeof entrada !== "object") return saida;
  for (const p of PERFIS) {
    const bruto = (entrada as Record<string, unknown>)[p];
    if (!bruto || typeof bruto !== "object") continue;
    for (const b of BLOCOS) {
      const v = (bruto as Record<string, unknown>)[b.chave];
      if (typeof v === "boolean") (saida[p] ??= {})[b.chave] = v;
    }
  }
  return saida;
}

export type Sinal = {
  cliente_id: string;
  cliente: string;
  codigo: string;
  gravidade: 1 | 2 | 3;
  quantidade: number;
  detalhe: string;
};

export const ROTULO_SINAL: Record<string, string> = {
  refacao: "Refações",
  atraso: "Tarefas atrasadas",
  pedido_atrasado: "Prazo prometido vencido",
  triagem_parada: "Triagem parada",
  cliente_sem_resposta: "Esperando o cliente",
};

export const O_QUE_FAZER: Record<string, string> = {
  refacao:
    "Marque um alinhamento com o cliente: revise o briefing e combine o que será aprovado antes de refazer.",
  atraso:
    "Reveja os prazos com a equipe e avise o cliente antes que ele pergunte.",
  pedido_atrasado:
    "Comunique o novo prazo ao cliente hoje e registre o motivo do atraso.",
  triagem_parada:
    "Faça a triagem hoje ou passe para outra pessoa; pedido parado vira reclamação.",
  cliente_sem_resposta:
    "Cobre o retorno por telefone ou WhatsApp e explique o efeito no prazo.",
};

export type NivelRisco = "alto" | "medio" | "atencao";

export const ROTULO_RISCO: Record<NivelRisco, string> = {
  alto: "Risco alto de ruído",
  medio: "Risco médio",
  atencao: "Fique de olho",
};

export type ResumoCliente = {
  clienteId: string;
  cliente: string;
  nivel: NivelRisco;
  pontos: number;
  sinais: Sinal[];
};

/** Agrupa os sinais por cliente e dá o nível de risco: soma das gravidades (6+ alto, 3+ médio). */
export function resumirPorCliente(sinais: Sinal[]): ResumoCliente[] {
  const por = new Map<string, Sinal[]>();
  for (const s of sinais)
    por.set(s.cliente_id, [...(por.get(s.cliente_id) ?? []), s]);
  return [...por.entries()]
    .map(([clienteId, lista]) => {
      const pontos = lista.reduce((n, s) => n + s.gravidade, 0);
      const nivel: NivelRisco =
        pontos >= 6 ? "alto" : pontos >= 3 ? "medio" : "atencao";
      return {
        clienteId,
        cliente: lista[0].cliente,
        nivel,
        pontos,
        sinais: [...lista].sort((a, b) => b.gravidade - a.gravidade),
      };
    })
    .sort(
      (a, b) =>
        b.pontos - a.pontos || a.cliente.localeCompare(b.cliente, "pt-BR"),
    );
}

export type FiltrosPainel = {
  cliente: string | null;
  /** 1 mostra tudo, 2 só alertas e críticos, 3 só críticos */
  gravidade: 1 | 2 | 3;
  /** janela, em dias, das refações e das próximas datas */
  dias: 7 | 30 | 90;
};

export const PERIODOS = [7, 30, 90] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê os filtros da URL; valor estranho volta ao padrão. */
export function lerFiltrosPainel(
  sp: Record<string, string | string[] | undefined>,
): FiltrosPainel {
  const um = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : "";
  const g = Number(um("gravidade"));
  const d = Number(um("dias"));
  return {
    cliente: UUID.test(um("cliente")) ? um("cliente") : null,
    gravidade: g === 2 || g === 3 ? g : 1,
    dias: d === 7 || d === 90 ? d : 30,
  };
}

export type TarefaAndamento = {
  etapa: string;
  tipo: string;
  prazo: string | null;
  iniciada_em: string | null;
  pessoa_id: string | null;
};

export type Gargalo = {
  etapa: string;
  total: number;
  atrasadas: number;
  semDono: number;
  /** dias da tarefa mais antiga na etapa */
  maisAntigaDias: number;
  comCliente: boolean;
};

/** Dias inteiros entre duas datas ISO (data ou timestamp); nunca negativo. */
export function diasEntre(desdeIso: string | null, hojeIso: string): number {
  if (!desdeIso) return 0;
  const a = Date.parse(`${desdeIso.slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${hojeIso}T12:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86400000));
}

/** Agrupa as tarefas em andamento por etapa e ordena pelo pior gargalo (atrasadas, depois tempo parado). */
export function calcularGargalos(
  tarefas: TarefaAndamento[],
  hoje: string,
): Gargalo[] {
  const por = new Map<string, Gargalo>();
  for (const t of tarefas) {
    const g = por.get(t.etapa) ?? {
      etapa: t.etapa,
      total: 0,
      atrasadas: 0,
      semDono: 0,
      maisAntigaDias: 0,
      comCliente: t.tipo === "aprovacao_cliente",
    };
    g.total++;
    if (t.prazo && t.prazo < hoje) g.atrasadas++;
    if (!t.pessoa_id && t.tipo !== "aprovacao_cliente") g.semDono++;
    g.maisAntigaDias = Math.max(
      g.maisAntigaDias,
      diasEntre(t.iniciada_em, hoje),
    );
    por.set(t.etapa, g);
  }
  return [...por.values()].sort(
    (a, b) =>
      b.atrasadas - a.atrasadas ||
      b.maisAntigaDias - a.maisAntigaDias ||
      b.total - a.total,
  );
}

/** Primeiro dia do mês de uma data ISO, deslocado em `meses` (pode ser negativo). */
export function inicioDoMes(hojeIso: string, meses = 0): string {
  const [a, m] = hojeIso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + meses, 1));
  return d.toISOString().slice(0, 10);
}

export type Aprovacao = {
  peca_id: string;
  cliente_id: string;
  decidida_em: string;
};

/** Posts aprovados (peças distintas) por mês: este mês, o anterior e o ranking por cliente do mês. */
export function calcularMagicNumber(aprovacoes: Aprovacao[], hojeIso: string) {
  const ini = inicioDoMes(hojeIso);
  const ant = inicioDoMes(hojeIso, -1);
  const fim = inicioDoMes(hojeIso, 1);
  const esteMes = new Map<string, string>();
  const mesAnterior = new Set<string>();
  for (const a of aprovacoes) {
    const dia = a.decidida_em.slice(0, 10);
    if (dia >= ini && dia < fim) esteMes.set(a.peca_id, a.cliente_id);
    else if (dia >= ant && dia < ini) mesAnterior.add(a.peca_id);
  }
  const porCliente = new Map<string, number>();
  for (const c of esteMes.values())
    porCliente.set(c, (porCliente.get(c) ?? 0) + 1);
  return {
    total: esteMes.size,
    anterior: mesAnterior.size,
    porCliente: [...porCliente.entries()]
      .map(([clienteId, total]) => ({ clienteId, total }))
      .sort((a, b) => b.total - a.total),
  };
}
