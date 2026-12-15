/** Reuniões: tipos, rótulos e conversão de data (a agência trabalha no horário de Brasília). */
export const TIPOS_REUNIAO = ["comercial", "cliente", "interna"] as const;
export type TipoReuniao = (typeof TIPOS_REUNIAO)[number];
export const ROTULO_TIPO_REUNIAO: Record<TipoReuniao, string> = {
  comercial: "Comercial (lead ou prospect)",
  cliente: "Com cliente",
  interna: "Interna",
};
export const RECORRENCIAS = [
  "nenhuma",
  "semanal",
  "quinzenal",
  "mensal",
] as const;
export type Recorrencia = (typeof RECORRENCIAS)[number];
export const ROTULO_RECORRENCIA: Record<Recorrencia, string> = {
  nenhuma: "Só esta vez",
  semanal: "Toda semana",
  quinzenal: "A cada 15 dias",
  mensal: "Todo mês",
};

/** "2026-12-15" + "14:30" (Brasília, sem horário de verão) → instante ISO. */
export function instanteBrasilia(dia: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^\d{2}:\d{2}$/.test(hora))
    return null;
  const d = new Date(`${dia}T${hora}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const fmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
export const quandoReuniao = (iso: string) => fmt.format(new Date(iso));

// ---- calendário (tudo no horário de Brasília) ----
const fDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
});
const fHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
export const diaDaReuniao = (iso: string) => fDia.format(new Date(iso));
export const horaDaReuniao = (iso: string) => fHora.format(new Date(iso));

export const VISTAS = ["mes", "semana", "dia"] as const;
export type Vista = (typeof VISTAS)[number];

/** Soma dias a uma data "AAAA-MM-DD" (sem depender do relógio nem do fuso). */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
export function somarMeses(dia: string, n: number): string {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
}
/** 0 = domingo. */
export function diaDaSemana(dia: string): number {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}
export const inicioDaSemana = (dia: string) =>
  somarDias(dia, -diaDaSemana(dia));

/** Dias que a vista mostra: a semana, o dia, ou as semanas inteiras que cobrem o mês. */
export function diasDaVista(vista: Vista, dia: string): string[] {
  if (vista === "dia") return [dia];
  if (vista === "semana") {
    const i = inicioDaSemana(dia);
    return Array.from({ length: 7 }, (_, k) => somarDias(i, k));
  }
  const primeiro = `${dia.slice(0, 7)}-01`;
  const proximo = somarMeses(primeiro, 1);
  const inicio = inicioDaSemana(primeiro);
  const fim = somarDias(proximo, -1);
  const total = Math.ceil(
    (Date.parse(fim) - Date.parse(inicio)) / 86400000 / 7 + 1 / 7,
  );
  return Array.from({ length: total * 7 }, (_, k) => somarDias(inicio, k));
}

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
const NOMES_DIA = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];
export const nomeDoMes = (dia: string) =>
  `${NOMES_MES[Number(dia.slice(5, 7)) - 1]} de ${dia.slice(0, 4)}`;
export const nomeDoDia = (dia: string) => NOMES_DIA[diaDaSemana(dia)];
export const diaCurto = (dia: string) =>
  `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
