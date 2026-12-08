export const STATUS_CONTRATO = {
  rascunho: "Rascunho",
  ativo: "Ativo",
  encerrado: "Encerrado",
  cancelado: "Cancelado",
} as const;
export type StatusContrato = keyof typeof STATUS_CONTRATO;

export const MODELOS_COBRANCA = {
  mensal: "Mensal fixo",
  por_entrega: "Por entrega",
  avulso: "Avulso",
} as const;

export const PERIODICIDADES = {
  mensal: "Mensal (zera todo mês)",
  vigencia: "Na vigência toda",
  avulso: "Avulso",
} as const;
export type Periodicidade = keyof typeof PERIODICIDADES;

export const REGRAS_EXCEDENTE = {
  pedir_autorizacao: "Pedir autorização",
  gerar_proposta: "Gerar proposta",
  bloquear: "Bloquear",
} as const;
export type RegraExcedente = keyof typeof REGRAS_EXCEDENTE;

/** Linha da view saldo_contrato. */
export type Saldo = {
  contrato_item_id: string;
  competencia: string;
  contratado: number;
  reservado: number;
  consumido: number;
  saldo: number;
  excedente: number;
  excedente_autorizado: number;
  percentual: number | string;
  alerta_percentual: number;
  em_alerta: boolean;
};

/** Competência (AAAA-MM) de hoje, no fuso de São Paulo. */
export function competenciaAtual(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" })
    .formatToParts(agora)
    .reduce<Record<string, string>>((m, p) => ({ ...m, [p.type]: p.value }), {});
  return `${partes.year}-${partes.month}`;
}

/** "2026-12" → "dez/2026"; "vigencia" → "vigência". */
export function nomeCompetencia(c: string) {
  if (c === "vigencia") return "vigência";
  const [ano, mes] = c.split("-");
  const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${meses[Number(mes) - 1] ?? mes}/${ano}`;
}

export type SituacaoFranquia = "ok" | "alerta" | "excedente" | "autorizado";

/** Situação do item: dentro, perto do limite, passou, ou passou e já foi autorizado. */
export function situacaoFranquia(s: Pick<Saldo, "excedente" | "excedente_autorizado" | "em_alerta">): SituacaoFranquia {
  if (s.excedente > 0) return s.excedente_autorizado >= s.excedente ? "autorizado" : "excedente";
  return s.em_alerta ? "alerta" : "ok";
}

/** Vigência a vencer: dias até o fim (negativo se já passou); nulo se não tem fim. */
export function diasParaFim(fim: string | null, hoje = new Date()) {
  if (!fim) return null;
  const alvo = new Date(`${fim}T12:00:00-03:00`).getTime();
  return Math.ceil((alvo - hoje.getTime()) / 86_400_000);
}

/** "R$ 3.500,00". */
export function dinheiro(valor: number | string | null | undefined) {
  if (valor === null || valor === undefined || valor === "") return "—";
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "01/10/2026" a partir de "2026-10-01" (sem mexer em fuso). */
export function dataBr(iso: string | null) {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** Lê dinheiro digitado: "3500", "3.500,50", "R$ 3500,5", "3500.50". Vazio → null; inválido → NaN. */
export function lerDinheiro(texto: FormDataEntryValue | null | undefined) {
  const s = String(texto ?? "").replace(/R\$|\s/g, "");
  if (!s) return null;
  const normal = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  return /^\d+(\.\d{1,2})?$/.test(normal) ? Number(normal) : Number.NaN;
}
