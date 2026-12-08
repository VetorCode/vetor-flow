export type TipoTarefa = "trabalho" | "aprovacao_interna" | "aprovacao_cliente";

export const ROTULOS_TIPO_TAREFA: Record<TipoTarefa, string> = {
  trabalho: "Trabalho",
  aprovacao_interna: "Aprovação interna",
  aprovacao_cliente: "Aprovação do cliente",
};

export const ROTULOS_MEDIDA = { peca: "Por peça", hora: "Por hora", diaria: "Por diária" } as const;

type TarefaPrazo = { dias: number; pos_publicacao: boolean };

/** Dias úteis do início da primeira tarefa até a publicação, e quantos vêm depois dela. */
export function resumoPrazo(tarefas: TarefaPrazo[]) {
  const antes = tarefas.filter((t) => !t.pos_publicacao).reduce((s, t) => s + t.dias, 0);
  const depois = tarefas.filter((t) => t.pos_publicacao).reduce((s, t) => s + t.dias, 0);
  return { antes, depois };
}

/** "1 dia útil", "3 dias úteis". */
export function diasUteis(n: number) {
  return `${n} ${n === 1 ? "dia útil" : "dias úteis"}`;
}
