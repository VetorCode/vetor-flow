import type { StatusPeca } from "./pedidos";

/** Como o cliente enxerga as peças: o que espera por ele, o que está em ajuste e o que já foi aprovado. */
export type GrupoPortal = "aprovar" | "ajuste" | "aprovadas";

export const GRUPOS_PORTAL: Record<GrupoPortal, { titulo: string; vazio: string }> = {
  aprovar: { titulo: "Aguardando sua aprovação", vazio: "Nada esperando por você agora." },
  ajuste: { titulo: "Em ajuste", vazio: "Nenhuma peça em ajuste." },
  aprovadas: { titulo: "Aprovadas e publicadas", vazio: "Ainda não há peças aprovadas." },
};

export function grupoDaPeca(status: StatusPeca | string): GrupoPortal | null {
  switch (status) {
    case "aprovacao_cliente":
      return "aprovar";
    case "em_ajuste":
      return "ajuste";
    case "aprovada":
    case "publicada":
    case "concluida":
      return "aprovadas";
    default:
      return null; // em produção ou cancelada: o cliente não vê a peça, só a fase do pedido
  }
}

export function agruparPecas<T extends { status: string }>(pecas: T[]): Record<GrupoPortal, T[]> {
  const grupos: Record<GrupoPortal, T[]> = { aprovar: [], ajuste: [], aprovadas: [] };
  for (const p of pecas) {
    const g = grupoDaPeca(p.status);
    if (g) grupos[g].push(p);
  }
  return grupos;
}
