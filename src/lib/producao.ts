import { ROTULO_TIPO_DO_FORMATO, type TipoDoFormato } from "@/lib/tipos-peca";
import { PRIORIDADE, type Prioridade } from "@/lib/pedidos";

/** Visões da página Produção: lista, quadro por etapa e calendário. */
export const VISTAS = {
  tabela: "Tabela",
  kanban: "Kanban",
  calendario: "Calendário",
} as const;
export type Vista = keyof typeof VISTAS;

export const STATUS_FILTRO = {
  abertas: "Em andamento",
  atrasadas: "Atrasadas",
  concluidas: "Concluídas",
  todas: "Todas",
} as const;
export type StatusFiltro = keyof typeof STATUS_FILTRO;

/** No calendário: peças no dia da publicação ou a etapa atual no dia do prazo. */
export const CALENDARIO_POR = {
  pub: "Publicação",
  prazo: "Prazo da etapa",
} as const;
export type CalendarioPor = keyof typeof CALENDARIO_POR;

export type Filtros = {
  vista: Vista;
  cliente: string | null;
  /** "eu", "sem" (sem responsável) ou o id de uma pessoa. */
  responsavel: string | null;
  etapa: string | null;
  status: StatusFiltro;
  prioridade: Prioridade | null;
  formato: string | null;
  /** Tipo de demanda (serviço): mostra só as peças dos formatos dele. */
  servico: string | null;
  q: string;
  /** AAAA-MM: mês do calendário (e filtro de publicação na tabela). */
  mes: string | null;
  cal: CalendarioPor;
  /** Tema editorial (linha editorial) de um plano do cliente. */
  tema: string | null;
  /** Canal/plataforma da peça (Instagram, LinkedIn, YouTube...). */
  plataforma: string | null;
  /** Marca do cliente (um cliente pode ter mais de uma). */
  marca: string | null;
  /** Tipo de peça: Social Media, Design, Vídeo ou Outros. */
  tipo: TipoDoFormato | null;
  /** AAAA-1 ou AAAA-2: semestre da publicação. */
  semestre: string | null;
  /** AAAA-1 a AAAA-6: bimestre da publicação. */
  bimestre: string | null;
  /** A pessoa escolheu a visão na URL (senão vale a padrão do serviço). */
  vistaEscolhida: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const SEMESTRE = /^\d{4}-[12]$/;
const BIMESTRE = /^\d{4}-[1-6]$/;

type Bruto = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Lê os parâmetros da URL com segurança: o que não faz sentido vira o padrão. */
export function lerFiltros(b: Bruto): Filtros {
  const vista = um(b.vista);
  const status = um(b.status);
  const cal = um(b.cal);
  const cliente = um(b.cliente);
  const responsavel = um(b.responsavel);
  const prioridade = um(b.prioridade);
  const formato = um(b.formato);
  const servico = um(b.servico);
  const mes = um(b.mes);
  const etapa = um(b.etapa)?.trim().slice(0, 80);
  const tema = um(b.tema);
  const plataforma = um(b.plataforma)?.trim().slice(0, 40);
  const marca = um(b.marca);
  const tipo = um(b.tipo);
  const semestre = um(b.semestre);
  const bimestre = um(b.bimestre);
  return {
    vista: vista && vista in VISTAS ? (vista as Vista) : "tabela",
    cliente: cliente && UUID.test(cliente) ? cliente : null,
    responsavel:
      responsavel === "eu" ||
      responsavel === "sem" ||
      (responsavel && UUID.test(responsavel))
        ? responsavel
        : null,
    etapa: etapa ? etapa : null,
    status:
      status && status in STATUS_FILTRO ? (status as StatusFiltro) : "abertas",
    prioridade:
      prioridade && prioridade in PRIORIDADE
        ? (prioridade as Prioridade)
        : null,
    formato: formato && UUID.test(formato) ? formato : null,
    servico: servico && UUID.test(servico) ? servico : null,
    q: (um(b.q) ?? "").trim().slice(0, 80),
    mes: mes && MES.test(mes) ? mes : null,
    cal: cal && cal in CALENDARIO_POR ? (cal as CalendarioPor) : "pub",
    tema: tema && UUID.test(tema) ? tema : null,
    plataforma: plataforma ? plataforma : null,
    marca: marca && UUID.test(marca) ? marca : null,
    tipo:
      tipo && tipo in ROTULO_TIPO_DO_FORMATO ? (tipo as TipoDoFormato) : null,
    semestre: semestre && SEMESTRE.test(semestre) ? semestre : null,
    bimestre: bimestre && BIMESTRE.test(bimestre) ? bimestre : null,
    vistaEscolhida: !!vista && vista in VISTAS,
  };
}

const PADRAO: Filtros = {
  vista: "tabela",
  cliente: null,
  responsavel: null,
  etapa: null,
  status: "abertas",
  prioridade: null,
  formato: null,
  servico: null,
  q: "",
  mes: null,
  cal: "pub",
  tema: null,
  plataforma: null,
  marca: null,
  tipo: null,
  semestre: null,
  bimestre: null,
  vistaEscolhida: false,
};

/** Endereço da página com os filtros atuais, trocando só o que mudou. Omite o que é padrão. */
export function enderecoProducao(
  atual: Filtros,
  mudanca: Partial<Filtros> = {},
) {
  const f = { ...atual, ...mudanca };
  const p = new URLSearchParams();
  for (const chave of Object.keys(PADRAO) as (keyof Filtros)[]) {
    if (chave === "vistaEscolhida") continue;
    // dentro de um serviço a visão padrão muda: a visão sempre vai explícita
    if (chave === "vista" && f.servico) {
      p.set("vista", f.vista);
      continue;
    }
    if (f[chave] !== PADRAO[chave] && f[chave] !== null && f[chave] !== "")
      p.set(chave, String(f[chave]));
  }
  const texto = p.toString();
  return texto ? `/producao?${texto}` : "/producao";
}

/** Quantos filtros (fora a visão) estão ligados. */
export function filtrosAtivos(f: Filtros) {
  return [
    f.cliente,
    f.responsavel,
    f.etapa,
    f.prioridade,
    f.formato,
    f.tema,
    f.plataforma,
    f.marca,
    f.tipo,
    f.semestre,
    f.bimestre,
    f.q,
    f.status !== "abertas" ? f.status : null,
  ].filter(Boolean).length;
}

// ---------------------------------------------------------------------------
// Kanban
// ---------------------------------------------------------------------------

/**
 * Colunas do quadro: as etapas dos formatos na ordem em que acontecem (menor posição
 * entre os formatos) e, no fim, etapas antigas que ainda têm peça e não existem mais
 * em nenhum formato.
 */
export function colunasDoKanban(
  config: { titulo: string; ordem: number }[],
  emUso: string[],
) {
  const menor = new Map<string, number>();
  for (const c of config)
    menor.set(c.titulo, Math.min(menor.get(c.titulo) ?? Infinity, c.ordem));
  const doFluxo = [...menor.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "pt-BR"))
    .map(([t]) => t);
  const extras: string[] = [];
  for (const t of emUso)
    if (!menor.has(t) && !extras.includes(t)) extras.push(t);
  return [...doFluxo, ...extras];
}

// ---------------------------------------------------------------------------
// Calendário (datas AAAA-MM-DD, sem fuso: só aritmética de calendário)
// ---------------------------------------------------------------------------

const NOMES_MES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function nomeDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${NOMES_MES[m - 1]} de ${a}`;
}

export function somarMeses(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Semanas do mês (domingo a sábado), com os dias dos meses vizinhos que completam a grade. */
export function gradeDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const primeiro = new Date(Date.UTC(a, m - 1, 1));
  const ultimo = new Date(Date.UTC(a, m, 0));
  const inicio = new Date(primeiro);
  inicio.setUTCDate(1 - primeiro.getUTCDay());
  const fim = new Date(ultimo);
  fim.setUTCDate(ultimo.getUTCDate() + (6 - ultimo.getUTCDay()));
  const semanas: { data: string; doMes: boolean }[][] = [];
  for (const d = new Date(inicio); d <= fim;) {
    const semana: { data: string; doMes: boolean }[] = [];
    for (let i = 0; i < 7; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      semana.push({ data: iso(d), doMes: d.getUTCMonth() === m - 1 });
    }
    semanas.push(semana);
  }
  return semanas;
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  return (
    partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : "")
  ).toUpperCase();
}
