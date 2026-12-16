/** Planejamento editorial: níveis, períodos e frentes sugeridas. Datas AAAA-MM-DD, sem fuso. */
export const NIVEIS = {
  anual: "Anual",
  semestral: "Semestral",
  mensal: "Mensal",
} as const;
export type Nivel = keyof typeof NIVEIS;

/** Frentes (pilares de conteúdo) comuns; a equipe pode escrever outra. */
export const FRENTES_SUGERIDAS = [
  "Institucional",
  "Produto e serviço",
  "Educativo",
  "Prova social",
  "Relacionamento",
  "Vendas e promoções",
  "Datas e sazonais",
] as const;

export const CORES_TEMA = [
  "#0e7c74",
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#475569",
] as const;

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
export const nomeDoMesPlano = (m: number) => NOMES_MES[m - 1];

const dois = (n: number) => String(n).padStart(2, "0");
const ultimoDia = (ano: number, mes: number) =>
  new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** Início e fim do período. `parte`: semestre (1 ou 2) ou mês (1 a 12); ignorada no anual. */
export function periodoDoPlano(nivel: Nivel, ano: number, parte: number) {
  if (nivel === "anual") return { inicio: `${ano}-01-01`, fim: `${ano}-12-31` };
  if (nivel === "semestral") {
    const s = parte === 2 ? 2 : 1;
    return s === 1
      ? { inicio: `${ano}-01-01`, fim: `${ano}-06-30` }
      : { inicio: `${ano}-07-01`, fim: `${ano}-12-31` };
  }
  const m = Math.min(12, Math.max(1, parte));
  return {
    inicio: `${ano}-${dois(m)}-01`,
    fim: `${ano}-${dois(m)}-${dois(ultimoDia(ano, m))}`,
  };
}

/** Rótulo curto do período: "2027", "1º semestre de 2027" ou "janeiro de 2027". */
export function rotuloDoPeriodo(nivel: Nivel, inicio: string) {
  const ano = Number(inicio.slice(0, 4));
  const mes = Number(inicio.slice(5, 7));
  if (nivel === "anual") return String(ano);
  if (nivel === "semestral") return `${mes <= 6 ? 1 : 2}º semestre de ${ano}`;
  return `${nomeDoMesPlano(mes)} de ${ano}`;
}

/** Semestre de publicação no formato do filtro: "2027-1" ou "2027-2". */
export function semestreDe(dataIso: string) {
  return `${dataIso.slice(0, 4)}-${Number(dataIso.slice(5, 7)) <= 6 ? 1 : 2}`;
}

export function limitesDoSemestre(semestre: string) {
  const [a, s] = semestre.split("-").map(Number);
  return periodoDoPlano("semestral", a, s);
}

/** Limites de um bimestre "AAAA-B" (B de 1 a 6): 1 = jan e fev, 2 = mar e abr... */
export function limitesDoBimestre(bimestre: string) {
  const [a, b] = bimestre.split("-").map(Number);
  const primeiro = (Math.min(6, Math.max(1, b)) - 1) * 2 + 1;
  return {
    inicio: `${a}-${dois(primeiro)}-01`,
    fim: `${a}-${dois(primeiro + 1)}-${dois(ultimoDia(a, primeiro + 1))}`,
  };
}

export type SituacaoPlano = "rascunho" | "enviado" | "ajustes" | "aprovado";
export const SITUACAO_PLANO: Record<SituacaoPlano, string> = {
  rascunho: "Rascunho",
  enviado: "Aguardando o cliente",
  ajustes: "Ajustes pedidos",
  aprovado: "Aprovado",
};
export const COR_SITUACAO_PLANO: Record<SituacaoPlano, string> = {
  rascunho: "bg-slate-100 text-slate-700",
  enviado: "bg-amber-100 text-amber-800",
  ajustes: "bg-orange-100 text-orange-800",
  aprovado: "bg-green-100 text-green-800",
};
