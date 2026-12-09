/**
 * Feriados nacionais e datas comemorativas do calendário (funções puras).
 * Os feriados daqui devem bater com app.feriado_nacional no banco (que dá o prazo em dias úteis).
 */

export type DiaEspecial = {
  data: string; // AAAA-MM-DD
  nome: string;
  /** feriado: sem expediente; facultativo: Carnaval, Cinzas e Corpus Christi (não pulam prazo). */
  tipo: "feriado" | "facultativo";
};

const dois = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
const somar = (d: Date, dias: number) =>
  new Date(d.getTime() + dias * 86_400_000);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const FIXOS: [number, number, string][] = [
  [1, 1, "Confraternização Universal"],
  [4, 21, "Tiradentes"],
  [5, 1, "Dia do Trabalho"],
  [9, 7, "Independência do Brasil"],
  [10, 12, "Nossa Senhora Aparecida"],
  [11, 2, "Finados"],
  [11, 15, "Proclamação da República"],
  [11, 20, "Dia da Consciência Negra"],
  [12, 25, "Natal"],
];

/** Feriados nacionais e pontos facultativos do ano, em ordem de data. */
export function diasEspeciaisDoAno(ano: number): DiaEspecial[] {
  const p = pascoa(ano);
  const lista: DiaEspecial[] = [
    ...FIXOS.map(([m, d, nome]) => ({
      data: `${ano}-${dois(m)}-${dois(d)}`,
      nome,
      tipo: "feriado" as const,
    })),
    { data: iso(somar(p, -48)), nome: "Carnaval", tipo: "facultativo" },
    { data: iso(somar(p, -47)), nome: "Carnaval", tipo: "facultativo" },
    {
      data: iso(somar(p, -46)),
      nome: "Quarta-feira de Cinzas",
      tipo: "facultativo",
    },
    { data: iso(somar(p, -2)), nome: "Sexta-feira Santa", tipo: "feriado" },
    { data: iso(somar(p, 60)), nome: "Corpus Christi", tipo: "facultativo" },
  ];
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}

/** Mapa data → dia especial para os anos pedidos (o calendário pode mostrar dezembro e janeiro juntos). */
export function mapaDeDiasEspeciais(anos: number[]): Map<string, DiaEspecial> {
  const m = new Map<string, DiaEspecial>();
  for (const ano of new Set(anos))
    for (const d of diasEspeciaisDoAno(ano)) m.set(d.data, d);
  return m;
}

export type DataComemorativa = {
  id: string;
  titulo: string;
  dia: number;
  mes: number;
  ano: number | null;
  antecedencia_dias: number;
};

const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** Dia em que a data cai naquele ano (29/02 cai em 28/02 nos anos que não são bissextos). */
export function dataNoAno(
  d: Pick<DataComemorativa, "dia" | "mes">,
  ano: number,
): string {
  const dia = d.mes === 2 && d.dia === 29 && !bissexto(ano) ? 28 : d.dia;
  return `${ano}-${dois(d.mes)}-${dois(dia)}`;
}

/** Próxima vez que a data acontece a partir de `hoje` (AAAA-MM-DD); nula se era só de um ano que passou. */
export function proximaOcorrencia(
  d: Pick<DataComemorativa, "dia" | "mes" | "ano">,
  hoje: string,
): string | null {
  const anoHoje = Number(hoje.slice(0, 4));
  const esteAno = dataNoAno(d, d.ano ?? anoHoje);
  if (esteAno >= hoje) return esteAno;
  return d.ano === null ? dataNoAno(d, anoHoje + 1) : null;
}

/** Datas do cliente que caem entre `inicio` e `fim` (inclusive), com o dia já calculado. */
export function datasNoPeriodo<T extends DataComemorativa>(
  itens: T[],
  inicio: string,
  fim: string,
): (T & { data: string })[] {
  const anos = [];
  for (let a = Number(inicio.slice(0, 4)); a <= Number(fim.slice(0, 4)); a++)
    anos.push(a);
  const saida: (T & { data: string })[] = [];
  for (const it of itens) {
    for (const a of it.ano === null ? anos : anos.filter((x) => x === it.ano)) {
      const data = dataNoAno(it, a);
      if (data >= inicio && data <= fim) saida.push({ ...it, data });
    }
  }
  return saida;
}

/** Quando o lembrete começa (a data menos a antecedência), para mostrar na lista do cliente. */
export function inicioDoLembrete(
  ocorrencia: string,
  antecedenciaDias: number,
): string {
  const [a, m, d] = ocorrencia.split("-").map(Number);
  return iso(somar(new Date(Date.UTC(a, m - 1, d)), -antecedenciaDias));
}

export const NOMES_MES = [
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
export const ANTECEDENCIAS = [0, 7, 14, 21, 30, 45, 60, 90] as const;
