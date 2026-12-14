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
