import type { StatusPeca } from "@/lib/pedidos";

/** Rótulo curto da "área" de uma etapa: o cargo que faz, ou o tipo da aprovação. */
export function areaDaEtapa(
  tipo: "trabalho" | "aprovacao_interna" | "aprovacao_cliente",
  entrega: string,
  cargoNome: string | null | undefined,
): string {
  if (tipo === "aprovacao_cliente") return "Cliente";
  if (tipo === "aprovacao_interna") return "Aprovação interna";
  if (cargoNome) return cargoNome;
  if (entrega === "briefing") return "Briefing";
  if (entrega === "conteudo") return "Conteúdo";
  if (entrega === "arquivo") return "Design";
  return "Etapa";
}

/** A etapa em que a peça está agora: a primeira em andamento ou, na falta, a primeira que aguarda. */
export function etapaAtualDe<T extends { status: string; ordem: number }>(
  etapas: T[],
): T | undefined {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem);
  return (
    ordenadas.find((e) => e.status === "em_andamento") ??
    ordenadas.find((e) => e.status === "pendente")
  );
}

export const PASSOS_DO_CLIENTE = [
  "Recebido",
  "Em criação",
  "Revisão da agência",
  "Aguardando você",
  "Concluída",
] as const;

/** Onde a peça está, na língua do cliente. `atual` é o índice em PASSOS_DO_CLIENTE (null se cancelada). */
export function etapasDoCliente(status: StatusPeca): {
  atual: number | null;
  nota: string | null;
} {
  switch (status) {
    case "em_producao":
      return { atual: 1, nota: "A agência está criando a peça." };
    case "em_ajuste":
      return {
        atual: 1,
        nota: "A agência está fazendo os ajustes que você pediu.",
      };
    case "revisao_interna":
      return {
        atual: 2,
        nota: "A agência está revisando antes de enviar para você.",
      };
    case "aprovacao_cliente":
      return { atual: 3, nota: "A peça está esperando a sua aprovação." };
    case "aprovada":
    case "publicada":
    case "concluida":
      return { atual: 4, nota: null };
    default:
      return { atual: null, nota: null };
  }
}

/** O que uma aprovação interna revisa: a etapa de trabalho imediatamente anterior (briefing, conteúdo ou arquivo). */
export function etapaRevisadaPor<
  T extends { ordem: number; tipo: string; status: string },
>(etapas: T[], aprovacao: { ordem: number }): T | undefined {
  return etapas
    .filter(
      (e) =>
        e.tipo === "trabalho" &&
        e.status !== "cancelada" &&
        e.ordem < aprovacao.ordem,
    )
    .sort((a, b) => b.ordem - a.ordem)[0];
}
