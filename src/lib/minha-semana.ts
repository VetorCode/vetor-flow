/** Grupos da "Minha semana": alteração do cliente primeiro, depois atrasadas, hoje e no prazo. */
export const PREFIXO_AJUSTE_CLIENTE = "Ajuste pedido pelo cliente";

export type GrupoSemana = "cliente" | "atrasadas" | "hoje" | "no_prazo";

export const TITULO_GRUPO_SEMANA: Record<GrupoSemana, string> = {
  cliente: "Alterações pedidas pelo cliente",
  atrasadas: "Atrasadas",
  hoje: "Para hoje",
  no_prazo: "No prazo",
};

export function veioDoCliente(motivo: string | null | undefined): boolean {
  return !!motivo && motivo.startsWith(PREFIXO_AJUSTE_CLIENTE);
}

type Item = {
  motivo_devolucao: string | null;
  situacao: "atrasada" | "hoje" | "proxima" | "sem_prazo" | string;
};

/** Cada tarefa cai em um só grupo; o pedido de alteração do cliente vence o prazo. */
export function grupoDaTarefa(t: Item): GrupoSemana {
  if (veioDoCliente(t.motivo_devolucao)) return "cliente";
  if (t.situacao === "atrasada") return "atrasadas";
  if (t.situacao === "hoje") return "hoje";
  return "no_prazo";
}

export function agruparSemana<T extends Item>(
  itens: T[],
): Record<GrupoSemana, T[]> {
  const g: Record<GrupoSemana, T[]> = {
    cliente: [],
    atrasadas: [],
    hoje: [],
    no_prazo: [],
  };
  for (const t of itens) g[grupoDaTarefa(t)].push(t);
  return g;
}
