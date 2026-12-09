/** Relatório mensal do cliente: tipos dos dados e as contas que a tela e o PDF compartilham. */

export type Totais = {
  total: number;
  aprovadas: number;
  publicadas: number;
  em_producao: number;
  aguardando_cliente: number;
  em_ajuste: number;
  canceladas: number;
  aprovadas_sem_ajuste: number;
  rodadas: number;
  pecas_acima_das_rodadas: number;
  excedentes: number;
};

export type Relatorio = {
  versao: number;
  fixado: boolean;
  competencia: string;
  agencia: string | null;
  gerado_em: string;
  cliente: { id: string; nome: string; rodadas_incluidas: number };
  totais: Totais;
  tempo_resposta_dias: number | null;
  por_formato: { formato: string; total: number; aprovadas: number }[];
  por_marca: { marca: string; cor: string | null; total: number }[];
  evolucao: { competencia: string; total: number; aprovadas: number }[];
  /** Só vem para quem pode ver contrato e franquia. */
  franquia?: {
    formato: string;
    marca: string | null;
    contratado: number;
    usado: number;
    excedente: number;
    percentual: number | string;
  }[];
  entregaveis?: {
    contrato: string;
    titulo: string;
    estado: string;
    prazo: string | null;
    entregue_em: string | null;
  }[];
  atrasos?: { dias: number; vezes: number };
};

const MESES = [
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

export const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "2026-11" → "novembro de 2026". */
export function rotuloDoMes(competencia: string) {
  const [ano, mes] = competencia.split("-");
  return `${MESES[Number(mes) - 1] ?? mes} de ${ano}`;
}

/** "2026-11" → "nov". */
export function mesCurto(competencia: string) {
  const [, mes] = competencia.split("-");
  return (MESES[Number(mes) - 1] ?? mes).slice(0, 3);
}

/** Competência do mês de uma data AAAA-MM-DD. */
export function competenciaDe(dataIso: string) {
  return dataIso.slice(0, 7);
}

/** Mês anterior: "2026-01" → "2025-12". */
export function mesAnterior(competencia: string) {
  const [a, m] = competencia.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/** Últimos `n` meses até `hoje` (AAAA-MM-DD), do mais recente para o mais antigo. */
export function ultimosMeses(hoje: string, n = 12) {
  const lista = [competenciaDe(hoje)];
  while (lista.length < n) lista.push(mesAnterior(lista[lista.length - 1]));
  return lista;
}

const nf = new Intl.NumberFormat("pt-BR");
const nf1 = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const numero = (n: number) => nf.format(n);
export const decimal = (n: number) => nf1.format(n);

export const porcento = (parte: number, todo: number) =>
  todo > 0 ? Math.round((parte / todo) * 100) : null;

/** Variação contra o mês anterior, pela série de evolução. */
export function variacaoDoMes(r: Relatorio) {
  const e = r.evolucao;
  const atual = e.at(-1)?.total ?? 0;
  const anterior = e.at(-2)?.total ?? 0;
  return { atual, anterior, diferenca: atual - anterior };
}

export type Segmento = {
  chave: string;
  rotulo: string;
  valor: number;
  /** Posição na paleta categórica, em ordem fixa. */
  cor: 1 | 2 | 3 | 4 | 5;
};

/** Onde estão as peças do mês, em partes de um todo. Partes zeradas não aparecem. */
export function segmentosDoMes(t: Totais): Segmento[] {
  const partes: Segmento[] = [
    {
      chave: "entregues",
      rotulo: "Aprovadas e publicadas",
      valor: t.aprovadas,
      cor: 1,
    },
    { chave: "ajuste", rotulo: "Em ajuste", valor: t.em_ajuste, cor: 2 },
    {
      chave: "cliente",
      rotulo: "Aguardando aprovação",
      valor: t.aguardando_cliente,
      cor: 3,
    },
    { chave: "producao", rotulo: "Em produção", valor: t.em_producao, cor: 4 },
  ];
  return partes.filter((p) => p.valor > 0);
}

export type SituacaoFranquia = "ok" | "atencao" | "excedeu";

export function situacaoDaFranquia(f: {
  contratado: number;
  usado: number;
  excedente: number;
}): SituacaoFranquia {
  if (f.excedente > 0 || f.usado > f.contratado) return "excedeu";
  return f.contratado > 0 && f.usado / f.contratado >= 0.8 ? "atencao" : "ok";
}

const pluraliza = (n: number, um: string, varios: string) =>
  `${numero(n)} ${n === 1 ? um : varios}`;

/** Frases curtas que resumem o mês, escritas para o cliente ler. */
export function destaques(r: Relatorio): string[] {
  const t = r.totais;
  const frases: string[] = [];
  const v = variacaoDoMes(r);

  if (t.total > 0) {
    let base = `${pluraliza(t.total, "peça trabalhada", "peças trabalhadas")} em ${rotuloDoMes(r.competencia)}`;
    if (v.anterior > 0) {
      if (v.diferenca > 0)
        base += `, ${pluraliza(v.diferenca, "a mais", "a mais")} que no mês anterior`;
      else if (v.diferenca < 0)
        base += `, ${pluraliza(-v.diferenca, "a menos", "a menos")} que no mês anterior`;
      else base += ", o mesmo volume do mês anterior";
    }
    frases.push(`${base}.`);
  } else {
    frases.push(
      `Nenhuma peça foi trabalhada em ${rotuloDoMes(r.competencia)}.`,
    );
  }

  if (t.aprovadas > 0) {
    const pct = porcento(t.aprovadas_sem_ajuste, t.aprovadas);
    if (pct !== null)
      frases.push(
        pct === 100
          ? "Todas as peças aprovadas passaram de primeira, sem pedido de ajuste."
          : `${pct}% das peças aprovadas passaram de primeira, sem pedido de ajuste.`,
      );
  }
  if (r.tempo_resposta_dias !== null)
    frases.push(
      `O tempo médio de resposta nas aprovações foi de ${decimal(r.tempo_resposta_dias)} dias.`,
    );
  if (t.aguardando_cliente > 0)
    frases.push(
      `${pluraliza(t.aguardando_cliente, "peça aguarda", "peças aguardam")} aprovação para seguir.`,
    );
  const cheias = (r.franquia ?? []).filter(
    (f) => situacaoDaFranquia(f) !== "ok",
  );
  for (const f of cheias.slice(0, 2)) {
    const nome = f.marca ? `${f.formato} (${f.marca})` : f.formato;
    frases.push(
      situacaoDaFranquia(f) === "excedeu"
        ? `${nome}: o contratado (${numero(f.contratado)}) foi ultrapassado.`
        : `${nome}: ${numero(f.usado)} de ${numero(f.contratado)} do contratado já foram usados.`,
    );
  }
  if (r.atrasos && r.atrasos.dias > 0)
    frases.push(
      `O cronograma do projeto foi deslocado em ${pluraliza(r.atrasos.dias, "dia", "dias")} por atrasos no envio de materiais.`,
    );
  return frases;
}

/** Eixo "bonito": maior valor arredondado para cima e passos inteiros. */
export function escalaDoEixo(maximo: number) {
  const m = Math.max(maximo, 1);
  const passo =
    m <= 4 ? 1 : m <= 10 ? 2 : m <= 20 ? 5 : m <= 50 ? 10 : m <= 100 ? 20 : 50;
  const topo = Math.ceil(m / passo) * passo;
  const marcas: number[] = [];
  for (let v = 0; v <= topo; v += passo) marcas.push(v);
  return { topo, marcas };
}

/** Texto do tempo em que o relatório foi gerado (AAAA-MM-DDTHH...) em pt-BR, fuso de São Paulo. */
export function dataHoraLegivel(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
