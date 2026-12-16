/** Notificações: tipos e o endereço para onde cada aviso leva. */
export const ROTULO_NOTIFICACAO = {
  sua_vez: "Sua vez",
  atribuida: "Escalado",
  devolvida: "Devolvida",
  comentario: "Comentário",
  triagem: "Triagem",
  versao_enviada: "Para aprovar",
  data_comemorativa: "Data do cliente",
  relatorio: "Relatório",
  emergencia: "Emergência",
  diaria: "Diária",
  reuniao: "Reunião",
  contrato: "Contrato",
  passagem: "Passagem",
  prazo: "Prazo",
  mencao: "Menção",
  planejamento: "Planejamento",
} as const;
export type TipoNotificacao = keyof typeof ROTULO_NOTIFICACAO;

export const COR_NOTIFICACAO: Record<TipoNotificacao, string> = {
  sua_vez: "bg-green-100 text-green-800",
  atribuida: "bg-blue-100 text-blue-800",
  devolvida: "bg-orange-100 text-orange-800",
  comentario: "bg-slate-100 text-slate-700",
  triagem: "bg-violet-100 text-violet-800",
  versao_enviada: "bg-amber-100 text-amber-800",
  data_comemorativa: "bg-pink-100 text-pink-800",
  relatorio: "bg-teal-100 text-teal-800",
  emergencia: "bg-red-100 text-red-800",
  diaria: "bg-rose-100 text-rose-800",
  reuniao: "bg-indigo-100 text-indigo-800",
  contrato: "bg-yellow-100 text-yellow-900",
  passagem: "bg-cyan-100 text-cyan-800",
  prazo: "bg-orange-100 text-orange-800",
  mencao: "bg-sky-100 text-sky-800",
  planejamento: "bg-emerald-100 text-emerald-800",
};

/** Abre o popup da tarefa na etapa certa; sem peça (triagem), a página do pedido. */
export function linkDaNotificacao(n: {
  tipo?: string;
  pedido_id: string | null;
  peca_id: string | null;
  tarefa_id: string | null;
  cliente_id?: string | null;
  /** Quem abre é o cliente: os avisos levam às telas do portal. */
  portal?: boolean;
}): string {
  if (n.portal) {
    if (n.tipo === "emergencia") return "/portal/emergencia";
    if (n.tipo === "diaria") return "/portal/diarias";
    if (n.tipo === "planejamento") return "/portal/planejamento";
    if (n.tipo === "mencao" && n.peca_id)
      return `/portal/conversas/${n.peca_id}`;
    if (n.tipo === "versao_enviada" && n.peca_id)
      return `/portal/pecas/${n.peca_id}`;
    if (n.tipo === "relatorio") return "/relatorios";
    if (n.tipo === "prazo") return "/portal/pedidos";
    return "/";
  }
  // planejamento aprovado ou com ajustes: abre o planejamento do cliente
  if (n.tipo === "planejamento" && n.cliente_id)
    return `/clientes/${n.cliente_id}/planejamento`;
  // emergência do cliente: a equipe abre a lista de emergências
  if (n.tipo === "emergencia") return "/emergencias";
  // diária: a equipe abre a agenda de diárias; o cliente, o portal de diárias
  if (n.tipo === "diaria") return "/diarias";
  // reunião marcada: abre a agenda de reuniões
  if (n.tipo === "reuniao") return "/reunioes";
  // passagem entre áreas: abre a lista de passagens
  if (n.tipo === "passagem") return "/passagens";
  // contrato a vencer: abre os contratos do cliente
  if (n.tipo === "contrato" && n.cliente_id)
    return `/clientes/${n.cliente_id}/contratos`;
  // relatório do mês: abre o relatório do cliente
  if (n.tipo === "relatorio" && n.cliente_id)
    return `/relatorios?cliente=${n.cliente_id}`;
  // lembrete de data comemorativa: abre as datas do cliente
  if (n.tipo === "data_comemorativa" && n.cliente_id)
    return `/clientes/${n.cliente_id}/datas`;
  // quem aprova pelo cliente abre a peça no portal
  if (n.tipo === "versao_enviada" && n.peca_id)
    return `/portal/pecas/${n.peca_id}`;
  if (!n.pedido_id) return "/";
  if (!n.peca_id) return `/pedidos/${n.pedido_id}`;
  return `/pedidos/${n.pedido_id}?peca=${n.peca_id}${n.tarefa_id ? `&etapa=${n.tarefa_id}` : ""}`;
}
