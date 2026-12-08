/** Versões de uma peça: o arquivo que a equipe entrega e o cliente aprova (ou pede ajuste). */

export const ESTADO_VERSAO = {
  interna: "Interna",
  enviada: "Aguardando o cliente",
  aprovada: "Aprovada",
  ajuste: "Ajuste pedido",
  substituida: "Substituída",
} as const;
export type EstadoVersao = keyof typeof ESTADO_VERSAO;

export const COR_ESTADO_VERSAO: Record<EstadoVersao, string> = {
  interna: "bg-slate-100 text-slate-700",
  enviada: "bg-amber-50 text-amber-800",
  aprovada: "bg-green-50 text-green-700",
  ajuste: "bg-orange-50 text-orange-800",
  substituida: "bg-slate-100 text-slate-500",
};

export const LIMITE_VERSAO = 50 * 1024 * 1024;

/** "1,2 MB", "340 KB"… para mostrar o tamanho do arquivo. */
export function tamanhoLegivel(bytes: number | null | undefined) {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** "Rodada 1 de 2" e, passando do combinado, "rodada extra". */
export function textoRodadas(usadas: number, incluidas: number) {
  if (usadas <= 0) return null;
  return usadas > incluidas ? `${usadas}ª rodada de ajuste (${usadas - incluidas} acima do combinado)` : `Rodada de ajuste ${usadas} de ${incluidas}`;
}
