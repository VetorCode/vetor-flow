/** Propostas: rótulos, totais, valor do contrato e agrupamento por etapa. */
export const ROTULO_STATUS_PROPOSTA = {
  rascunho: "Rascunho",
  aguardando: "Aguardando",
  enviada: "Enviada",
  em_alteracao: "Em alteração",
  aprovada: "Aprovada",
  recusada: "Recusada",
} as const;
export type StatusProposta = keyof typeof ROTULO_STATUS_PROPOSTA;
export const STATUS_EM_ABERTO: StatusProposta[] = [
  "rascunho",
  "aguardando",
  "enviada",
  "em_alteracao",
];

export const COR_STATUS_PROPOSTA: Record<StatusProposta | "vencida", string> = {
  rascunho: "bg-slate-100 text-slate-700",
  aguardando: "bg-violet-100 text-violet-800",
  enviada: "bg-blue-100 text-blue-800",
  em_alteracao: "bg-yellow-100 text-yellow-900",
  aprovada: "bg-green-100 text-green-800",
  recusada: "bg-red-100 text-red-800",
  vencida: "bg-amber-100 text-amber-900",
};

export const ROTULO_COBRANCA_ITEM = {
  mensal: "Recorrência mensal",
  avulso: "Pagamento único",
  vigencia: "Pagamento único, franquia na vigência",
} as const;
export type CobrancaItem = keyof typeof ROTULO_COBRANCA_ITEM;

export type SecaoServico = { titulo: string; texto: string };

/** Bloco antes dos serviços (leitura do desafio, diagnóstico...), com imagens opcionais. */
export type BlocoProposta = {
  tipo: "texto" | "diagnostico" | "destaque";
  titulo: string;
  corpo: string;
  imagens: { caminho: string; legenda: string }[];
};

export type AgruparPor = "etapa" | "grupo" | "nenhum";
export const ROTULO_AGRUPAR_POR: Record<AgruparPor, string> = {
  etapa: "Por etapa",
  grupo: "Por tipo de serviço",
  nenhum: "Sem agrupar",
};
export const ROTULO_TIPO_BLOCO = {
  texto: "Texto",
  diagnostico: "Diagnóstico",
  destaque: "Destaque",
} as const;

export type ItemProposta = {
  titulo: string;
  descricao: string | null;
  inclui: string[];
  etapa: string | null;
  /** Tipo de serviço (Marketing, Branding, Audiovisual...): agrupa o serviço no link. */
  grupo?: string | null;
  /** Seções que o cliente abre uma a uma, dentro do serviço. */
  secoes?: SecaoServico[];
  prazo: string | null;
  incluido: boolean;
  quantidade: number | string;
  periodicidade: CobrancaItem;
  valor_unitario: number | string;
  formato_id?: string | null;
  servico_id?: string | null;
  sugestao_id?: string | null;
};

export type Pagamento = {
  avista?: { ativo?: boolean; detalhe?: string };
  parcelado?: { ativo?: boolean; parcelas?: number; detalhe?: string };
  recorrente?: { ativo?: boolean; detalhe?: string };
};

/** Valor da linha em centavos (evita erro de ponto flutuante). */
export function totalDoItem(
  i: Pick<ItemProposta, "quantidade" | "valor_unitario">,
) {
  return Math.round(Number(i.valor_unitario) * 100) * Number(i.quantidade);
}

type ItemDeValor = Pick<
  ItemProposta,
  "quantidade" | "valor_unitario" | "periodicidade"
> & { incluido?: boolean; prazo?: string | null };

/** Totais em reais dos serviços incluídos: o que se paga todo mês e o que se paga uma vez. */
export function totaisDaProposta(itens: ItemDeValor[]) {
  let mensal = 0;
  let unico = 0;
  for (const i of itens) {
    if (i.incluido === false) continue;
    if (i.periodicidade === "mensal") mensal += totalDoItem(i);
    else unico += totalDoItem(i);
  }
  return { mensal: mensal / 100, unico: unico / 100 };
}

/** Meses lidos do prazo ("12 meses" → 12). Sem número, 0. */
export function mesesDoPrazo(prazo: string | null | undefined): number {
  const achado = String(prazo ?? "").match(/\d+/);
  const meses = achado ? Number(achado[0]) : 0;
  return meses > 0 ? meses : 0;
}

/**
 * Valor total do contrato: pagamentos únicos mais cada recorrência pelo seu prazo (ou pelo
 * prazo padrão). Sem prazo numa recorrência, não presume duração e devolve null.
 */
export function valorDoContrato(
  itens: ItemDeValor[],
  mesesPadrao = 0,
): { total: number; meses: number } | null {
  const ativos = itens.filter((i) => i.incluido !== false);
  const unico = ativos
    .filter((i) => i.periodicidade !== "mensal")
    .reduce((t, i) => t + totalDoItem(i), 0);
  const recorrentes = ativos
    .filter((i) => i.periodicidade === "mensal" && totalDoItem(i) > 0)
    .map((i) => ({
      mensal: totalDoItem(i),
      meses: mesesDoPrazo(i.prazo) || mesesPadrao,
    }));
  if (!recorrentes.length)
    return unico > 0 ? { total: unico / 100, meses: 0 } : null;
  if (recorrentes.some((r) => !r.meses)) return null;
  const total = unico + recorrentes.reduce((t, r) => t + r.mensal * r.meses, 0);
  return {
    total: total / 100,
    meses: Math.max(...recorrentes.map((r) => r.meses)),
  };
}

/** Nas somas internas (lista, CRM, lead), recorrência sem prazo conta como 12 meses. */
export const MESES_PADRAO_RECORRENCIA = 12;

/**
 * Valor final da proposta: pagamentos únicos mais cada recorrência pelo prazo. Serviço mensal sem
 * prazo não tem como ser multiplicado: fica fora do total e é contado em `semPrazo`, para a tela
 * avisar. Os pagamentos únicos entram sempre.
 */
export function valorFinalDaProposta(
  itens: ItemDeValor[],
  mesesPadrao = 0,
): { total: number; meses: number; semPrazo: number } | null {
  const ativos = itens.filter((i) => i.incluido !== false);
  let centavos = 0;
  let meses = 0;
  let semPrazo = 0;
  for (const i of ativos) {
    const valor = totalDoItem(i);
    if (i.periodicidade !== "mensal") {
      centavos += valor;
      continue;
    }
    if (valor <= 0) continue;
    const m = mesesDoPrazo(i.prazo) || mesesPadrao;
    if (!m) {
      semPrazo += 1;
      continue;
    }
    centavos += valor * m;
    meses = Math.max(meses, m);
  }
  if (centavos <= 0 && semPrazo === 0) return null;
  return { total: centavos / 100, meses, semPrazo };
}

/** Situação para mostrar: em aberto com validade vencida aparece como "Vencida". */
export function situacaoDaProposta(
  status: StatusProposta,
  validadeAte: string | null,
  hoje: string,
): StatusProposta | "vencida" {
  if (STATUS_EM_ABERTO.includes(status) && validadeAte && validadeAte < hoje)
    return "vencida";
  return status;
}

export const ROTULO_SITUACAO: Record<StatusProposta | "vencida", string> = {
  ...ROTULO_STATUS_PROPOSTA,
  vencida: "Vencida",
};

/** Agrupa os serviços por etapa, na ordem em que aparecem; sem etapa vão para o fim. */
export function agruparPorEtapa<T extends { etapa: string | null }>(
  itens: T[],
): { etapa: string; itens: T[] }[] {
  const mapa = new Map<string, T[]>();
  for (const i of itens) {
    const chave = i.etapa?.trim() ?? "";
    mapa.set(chave, [...(mapa.get(chave) ?? []), i]);
  }
  const grupos = [...mapa.entries()].map(([etapa, lista]) => ({
    etapa,
    itens: lista,
  }));
  return [...grupos.filter((g) => g.etapa), ...grupos.filter((g) => !g.etapa)];
}

/** Dias inteiros sem alteração (0 enquanto dentro do limite de 3 dias). */
export function diasParada(atualizadoEm: string, hoje: string): number {
  const dias = Math.floor(
    (Date.parse(`${hoje}T12:00:00Z`) -
      Date.parse(`${atualizadoEm.slice(0, 10)}T12:00:00Z`)) /
      86_400_000,
  );
  return dias > 3 ? dias : 0;
}

/** Endereço público da proposta. */
export function linkDaProposta(origem: string, slug: string) {
  return `${origem.replace(/\/$/, "")}/p/${slug}`;
}

/** Agrupa os serviços pela chave escolhida (etapa ou tipo de serviço), na ordem em que aparecem. */
export function agruparServicos<
  T extends { etapa: string | null; grupo?: string | null },
>(itens: T[], por: AgruparPor): { nome: string; itens: T[] }[] {
  if (por === "nenhum") return [{ nome: "", itens }];
  const mapa = new Map<string, T[]>();
  for (const i of itens) {
    const chave = ((por === "grupo" ? i.grupo : i.etapa) ?? "").trim();
    mapa.set(chave, [...(mapa.get(chave) ?? []), i]);
  }
  const grupos = [...mapa.entries()].map(([nome, lista]) => ({
    nome,
    itens: lista,
  }));
  return [...grupos.filter((g) => g.nome), ...grupos.filter((g) => !g.nome)];
}

/** Tamanho máximo de cada imagem anexada a um bloco da proposta. */
export const LIMITE_IMAGEM_PROPOSTA = 8 * 1024 * 1024;
