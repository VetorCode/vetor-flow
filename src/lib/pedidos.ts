export const ESTADO_PEDIDO = {
  triagem: "Triagem",
  em_producao: "Em produção",
  concluido: "Concluído",
  cancelado: "Cancelado",
} as const;
export type EstadoPedido = keyof typeof ESTADO_PEDIDO;

export const COR_ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  triagem: "bg-blue-50 text-blue-700",
  em_producao: "bg-accent text-accent-foreground",
  concluido: "bg-muted text-muted-foreground",
  cancelado: "bg-red-50 text-red-700",
};

export const PRIORIDADE = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
} as const;
export type Prioridade = keyof typeof PRIORIDADE;

export const COMPLEXIDADE = {
  P: "P · simples",
  M: "M · média",
  G: "G · grande",
  GG: "GG · muito grande",
} as const;

export const STATUS_PECA = {
  em_producao: "Em produção",
  revisao_interna: "Revisão interna",
  aprovacao_cliente: "Aprovação do cliente",
  em_ajuste: "Em ajuste",
  aprovada: "Aprovada",
  publicada: "Publicada",
  concluida: "Concluída",
  cancelada: "Cancelada",
} as const;
export type StatusPeca = keyof typeof STATUS_PECA;

export const COR_STATUS_PECA: Record<StatusPeca, string> = {
  em_producao: "bg-accent text-accent-foreground",
  revisao_interna: "bg-violet-50 text-violet-700",
  aprovacao_cliente: "bg-amber-50 text-amber-800",
  em_ajuste: "bg-orange-50 text-orange-700",
  aprovada: "bg-emerald-50 text-emerald-700",
  publicada: "bg-blue-50 text-blue-700",
  concluida: "bg-muted text-muted-foreground",
  cancelada: "bg-red-50 text-red-700",
};

export const TIPO_TAREFA = {
  trabalho: "Trabalho",
  aprovacao_interna: "Aprovação interna",
  aprovacao_cliente: "Aprovação do cliente",
} as const;

export const STATUS_TAREFA = {
  pendente: "Aguardando",
  em_andamento: "Em andamento",
  concluida: "Concluída",
  cancelada: "Cancelada",
} as const;
export type StatusTarefa = keyof typeof STATUS_TAREFA;

export type FaseCliente =
  "recebido" | "em_producao" | "para_aprovar" | "concluido" | "cancelado";

export const ROTULO_FASE: Record<FaseCliente, string> = {
  recebido: "Recebido",
  em_producao: "Em produção",
  para_aprovar: "Para aprovar",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

/** O que o cliente enxerga do pedido: Recebido, Em produção, Para aprovar ou Concluído. */
export function faseDoCliente(
  estado: EstadoPedido,
  statusPecas: string[],
): FaseCliente {
  if (estado === "triagem") return "recebido";
  if (estado === "concluido") return "concluido";
  if (estado === "cancelado") return "cancelado";
  return statusPecas.includes("aprovacao_cliente")
    ? "para_aprovar"
    : "em_producao";
}

export type SituacaoPrazo = "atrasada" | "hoje" | "proxima" | "sem_prazo";

/** Compara o prazo (AAAA-MM-DD) com hoje (AAAA-MM-DD, fuso de São Paulo). */
export function situacaoDoPrazo(
  prazo: string | null,
  hoje: string,
): SituacaoPrazo {
  if (!prazo) return "sem_prazo";
  if (prazo < hoje) return "atrasada";
  return prazo === hoje ? "hoje" : "proxima";
}

/** Data de hoje em São Paulo no formato AAAA-MM-DD. */
export function hojeIso(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(agora);
}

/** Linha da triagem enviada ao banco. */
export type LinhaTriagem = {
  formato_id: string;
  marca_id?: string;
  /** Tipo confirmado pelo atendimento (sem ele, vale o padrão do formato). */
  tipo?: string;
  quantidade: number;
  titulo?: string;
  plataforma?: string;
  data_publicacao?: string;
};

/** Como o cliente lê o prazo: só o prazo oficial vale; a sugestão dele fica "aguardando" até o atendimento responder. */
export function textoPrazoCliente(
  p: {
    prazo_prometido?: string | null;
    prazo_sugerido?: string | null;
    prazo_situacao?: string | null;
    prazo_justificativa?: string | null;
  },
  formatar: (iso: string) => string,
): string | null {
  if (p.prazo_prometido) {
    const base = `prazo ${formatar(p.prazo_prometido)}`;
    return p.prazo_situacao === "alterado" && p.prazo_justificativa
      ? `${base} (você sugeriu ${p.prazo_sugerido ? formatar(p.prazo_sugerido) : "outra data"}: ${p.prazo_justificativa})`
      : base;
  }
  if (p.prazo_sugerido)
    return `prazo sugerido ${formatar(p.prazo_sugerido)}, aguardando confirmação da agência`;
  return null;
}

/** Dia (AAAA-MM-DD, horário de São Paulo) em que o pedido foi solicitado, a partir do `criado_em`. */
export function diaDaSolicitacao(criadoEm: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(criadoEm));
}

/** Resumo das datas do pedido: solicitação, entrega pedida pelo cliente e entrega que vale. */
export function datasDoPedido(p: {
  criado_em: string;
  prazo_sugerido: string | null;
  prazo_prometido: string | null;
  prazo_situacao?: "aguardando" | "confirmado" | "alterado" | null;
}): { rotulo: string; valor: string }[] {
  const br = (iso: string) => iso.split("-").reverse().join("/");
  const lista = [
    { rotulo: "Solicitado em", valor: br(diaDaSolicitacao(p.criado_em)) },
    {
      rotulo: "Entrega pedida pelo cliente",
      valor: p.prazo_sugerido ? br(p.prazo_sugerido) : "sem data",
    },
  ];
  if (p.prazo_prometido) {
    const nota =
      p.prazo_situacao === "alterado"
        ? " (ajustada pelo atendimento)"
        : p.prazo_situacao === "confirmado"
          ? " (aprovada pelo atendimento)"
          : "";
    lista.push({
      rotulo: "Entrega prometida",
      valor: `${br(p.prazo_prometido)}${nota}`,
    });
  } else {
    lista.push({
      rotulo: "Entrega prometida",
      valor: "aguardando o atendimento",
    });
  }
  return lista;
}
