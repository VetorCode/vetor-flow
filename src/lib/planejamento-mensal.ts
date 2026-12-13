/** Planejamento mensal: em que pé está o mês de cada cliente. */
export type SituacaoMes = "falta" | "rascunho" | "aprovado" | "publicado";

export const ROTULO_SITUACAO_MES: Record<SituacaoMes, string> = {
  falta: "Falta planejar",
  rascunho: "Em rascunho",
  aprovado: "Aprovado, falta publicar",
  publicado: "Publicado",
};

export const COR_SITUACAO_MES: Record<SituacaoMes, string> = {
  falta: "bg-red-100 text-red-800",
  rascunho: "bg-amber-100 text-amber-900",
  aprovado: "bg-blue-100 text-blue-800",
  publicado: "bg-green-100 text-green-800",
};

export type PecaDoMes = { status: string };

export type ResumoMes = {
  total: number;
  rascunho: number;
  aprovadas: number;
  publicadas: number;
  situacao: SituacaoMes;
};

const PUBLICADAS = ["publicada", "concluida"];

/**
 * - sem plano mensal e sem peças: falta planejar
 * - todas publicadas: publicado
 * - todas aprovadas ou publicadas (e ao menos uma ainda não publicada): aprovado
 * - o resto (plano sem peças, ou peças ainda em produção, revisão, aprovação ou ajuste): rascunho
 * Peças canceladas não contam.
 */
export function resumirMes(temPlano: boolean, pecas: PecaDoMes[]): ResumoMes {
  const validas = pecas.filter((p) => p.status !== "cancelada");
  const publicadas = validas.filter((p) =>
    PUBLICADAS.includes(p.status),
  ).length;
  const aprovadas = validas.filter((p) => p.status === "aprovada").length;
  const total = validas.length;
  const rascunho = total - publicadas - aprovadas;
  let situacao: SituacaoMes;
  if (total === 0) situacao = temPlano ? "rascunho" : "falta";
  else if (publicadas === total) situacao = "publicado";
  else if (rascunho === 0) situacao = "aprovado";
  else situacao = "rascunho";
  return { total, rascunho, aprovadas, publicadas, situacao };
}

const ORDEM: Record<SituacaoMes, number> = {
  falta: 0,
  rascunho: 1,
  aprovado: 2,
  publicado: 3,
};

export function ordenarPorSituacao<
  T extends { situacao: SituacaoMes; cliente: string },
>(l: T[]): T[] {
  return [...l].sort(
    (a, b) =>
      ORDEM[a.situacao] - ORDEM[b.situacao] ||
      a.cliente.localeCompare(b.cliente, "pt-BR"),
  );
}

/** Último dia do mês "AAAA-MM". */
export function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}
