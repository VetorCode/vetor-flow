/** Notificações: tipos e o endereço para onde cada aviso leva. */
export const ROTULO_NOTIFICACAO = {
  sua_vez: "Sua vez",
  atribuida: "Escalado",
  devolvida: "Devolvida",
  comentario: "Comentário",
  triagem: "Triagem",
} as const;
export type TipoNotificacao = keyof typeof ROTULO_NOTIFICACAO;

export const COR_NOTIFICACAO: Record<TipoNotificacao, string> = {
  sua_vez: "bg-green-100 text-green-800",
  atribuida: "bg-blue-100 text-blue-800",
  devolvida: "bg-orange-100 text-orange-800",
  comentario: "bg-slate-100 text-slate-700",
  triagem: "bg-violet-100 text-violet-800",
};

/** Abre o popup da tarefa na etapa certa; sem peça (triagem), a página do pedido. */
export function linkDaNotificacao(n: {
  pedido_id: string | null;
  peca_id: string | null;
  tarefa_id: string | null;
}): string {
  if (!n.pedido_id) return "/";
  if (!n.peca_id) return `/pedidos/${n.pedido_id}`;
  return `/pedidos/${n.pedido_id}?peca=${n.peca_id}${n.tarefa_id ? `&etapa=${n.tarefa_id}` : ""}`;
}
