/** Tipos de peça: o que a peça é (e, no design, para onde vai). */
export type TipoPeca =
  | "social"
  | "design_digital"
  | "design_impresso"
  | "design_ambos"
  | "video"
  | "outros";

/** Tipo do formato no catálogo (Configurações → Formatos). */
export type TipoDoFormato = "social" | "design" | "video" | "outros";

export const TIPOS_PECA: { chave: TipoPeca; rotulo: string }[] = [
  { chave: "social", rotulo: "Social Media" },
  { chave: "design_digital", rotulo: "Design digital" },
  { chave: "design_impresso", rotulo: "Design impresso" },
  { chave: "design_ambos", rotulo: "Design digital e impresso" },
  { chave: "video", rotulo: "Vídeo" },
  { chave: "outros", rotulo: "Outros" },
];

export const ROTULO_TIPO: Record<TipoPeca, string> = Object.fromEntries(
  TIPOS_PECA.map((t) => [t.chave, t.rotulo]),
) as Record<TipoPeca, string>;

export const ROTULO_TIPO_DO_FORMATO: Record<TipoDoFormato, string> = {
  social: "Social Media",
  design: "Design",
  video: "Vídeo",
  outros: "Outros",
};

export const tipoValido = (v: unknown): v is TipoPeca =>
  typeof v === "string" && v in ROTULO_TIPO;

/** Grupo visual do tipo (as três variações de design compartilham a cor). */
export const grupoDoTipo = (t: TipoPeca): TipoDoFormato =>
  t.startsWith("design") ? "design" : (t as TipoDoFormato);

/** Tipo padrão de uma peça de um formato do catálogo. */
export const tipoPadraoDoFormato = (
  f: TipoDoFormato | null | undefined,
): TipoPeca => (f === "design" ? "design_digital" : (f ?? "social"));

/** Só Social Media é publicada: os demais tipos não pedem plataforma nem data de publicação. */
export const tipoPublica = (t: TipoPeca) => t === "social";

/** Ordem de exibição dos tipos de um conjunto. */
export const ordenarTipos = (tipos: Iterable<TipoPeca>): TipoPeca[] => {
  const ordem = TIPOS_PECA.map((t) => t.chave);
  return [...new Set(tipos)].sort(
    (a, b) => ordem.indexOf(a) - ordem.indexOf(b),
  );
};
