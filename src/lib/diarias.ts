/** Agenda de diária (Audiovisual): rótulos, categorias de despesa e soma para o relatório. */
export const ROTULO_PERIODO = {
  dia_inteiro: "Dia inteiro",
  manha: "Manhã",
  tarde: "Tarde",
} as const;

export const ROTULO_COBERTURA = {
  contrato: "Pelo contrato",
  direto: "Contratada direto",
  adicional: "Diária adicional",
} as const;

export const ROTULO_STATUS_DIARIA = {
  solicitada: "Aguardando a agência",
  confirmada: "Confirmada",
  recusada: "Recusada",
  realizada: "Realizada",
  cancelada: "Cancelada",
} as const;

export const COR_STATUS_DIARIA: Record<
  keyof typeof ROTULO_STATUS_DIARIA,
  string
> = {
  solicitada: "bg-amber-100 text-amber-900",
  confirmada: "bg-blue-100 text-blue-800",
  recusada: "bg-red-100 text-red-800",
  realizada: "bg-green-100 text-green-800",
  cancelada: "bg-slate-100 text-slate-700",
};

export const ROTULO_CATEGORIA_DESPESA = {
  deslocamento: "Deslocamento",
  combustivel: "Combustível",
  hospedagem: "Hospedagem",
  alimentacao: "Alimentação",
  materiais: "Materiais",
  transporte: "Transporte",
  equipamento: "Equipamento",
  freelancer: "Freelancer",
  outros: "Outros",
} as const;

/** Foto de comprovante ou de painel: até 15 MB, só imagem. */
export const LIMITE_FOTO_DESPESA = 15 * 1024 * 1024;
export type CategoriaDespesa = keyof typeof ROTULO_CATEGORIA_DESPESA;

export type Despesa = { categoria: CategoriaDespesa; valor: number | string };

/** Soma em centavos para não acumular erro de ponto flutuante. */
export function somarDespesas(despesas: Pick<Despesa, "valor">[]): number {
  return (
    despesas.reduce((s, d) => s + Math.round(Number(d.valor) * 100), 0) / 100
  );
}

export function totaisPorCategoria(
  despesas: Despesa[],
): Record<CategoriaDespesa, number> {
  const t = Object.fromEntries(
    Object.keys(ROTULO_CATEGORIA_DESPESA).map((k) => [k, 0]),
  ) as Record<CategoriaDespesa, number>;
  for (const d of despesas)
    t[d.categoria] = Math.round((t[d.categoria] + Number(d.valor)) * 100) / 100;
  return t;
}

/** Mês "AAAA-MM" válido (padrão: o mês de `hoje`). */
export function mesValido(texto: string | undefined, hoje: string): string {
  return texto && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto)
    ? texto
    : hoje.slice(0, 7);
}

/** Uma célula de CSV (aspas duplicadas, e protegida contra fórmula no Excel). */
export function celulaCsv(v: string | number | null | undefined): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const ROTULO_CATEGORIA_CHECKLIST = {
  equipamento: "Equipamento",
  documentos: "Documentos",
  logistica: "Logística",
  pos: "Pós-gravação",
} as const;
export type CategoriaChecklist = keyof typeof ROTULO_CATEGORIA_CHECKLIST;

export const ROTULO_CATEGORIA_BROLL = {
  drone: "Drone",
  detalhe: "Detalhe / close",
  wide: "Plano aberto (wide)",
  entrevista: "Entrevista",
  timelapse: "Time-lapse",
  natureza: "Natureza",
  maquina: "Máquina / equipamento",
} as const;
export type CategoriaBroll = keyof typeof ROTULO_CATEGORIA_BROLL;

export const ROTULO_PRIORIDADE_BROLL = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
} as const;
export type PrioridadeBroll = keyof typeof ROTULO_PRIORIDADE_BROLL;

/** "3 de 8" e a porcentagem, para o checklist e as listas de cenas. */
export function progresso(feitos: number, total: number) {
  return {
    texto: `${feitos} de ${total}`,
    percentual: total === 0 ? 0 : Math.round((feitos / total) * 100),
  };
}
