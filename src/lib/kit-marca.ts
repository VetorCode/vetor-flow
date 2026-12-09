/**
 * Kit de marca: o padrão de arquivos de identidade visual, igual para a agência e para cada cliente.
 * Cada posição guarda um arquivo ativo. A lista abaixo é a única fonte da verdade (telas e ações).
 */

export const SLOTS = [
  {
    chave: "principal",
    rotulo: "Logo principal",
    ajuda: "A versão de uso geral da marca.",
    exts: ["png"],
    fundo: "claro",
  },
  {
    chave: "vertical",
    rotulo: "Variação vertical",
    ajuda: "Símbolo em cima, nome embaixo.",
    exts: ["png"],
    fundo: "claro",
  },
  {
    chave: "horizontal",
    rotulo: "Variação horizontal",
    ajuda: "Símbolo e nome lado a lado.",
    exts: ["png"],
    fundo: "claro",
  },
  {
    chave: "icone",
    rotulo: "Ícone",
    ajuda: "Só o símbolo, de preferência quadrado.",
    exts: ["png"],
    fundo: "claro",
  },
  {
    chave: "negativo",
    rotulo: "Logo negativo",
    ajuda: "Versão clara, para usar sobre fundos escuros.",
    exts: ["png"],
    fundo: "escuro",
  },
  {
    chave: "positivo",
    rotulo: "Logo positivo",
    ajuda: "Versão escura, para usar sobre fundos claros.",
    exts: ["png"],
    fundo: "claro",
  },
  {
    chave: "vetor",
    rotulo: "Logo em vetor",
    ajuda: "Arquivo aberto para o designer: AI, Corel (CDR), EPS, SVG ou PDF.",
    exts: ["ai", "cdr", "eps", "svg", "pdf"],
    fundo: null,
  },
  {
    chave: "manual",
    rotulo: "Manual da marca (brandbook)",
    ajuda: "Arquivo PDF ou o link do manual online.",
    exts: ["pdf"],
    fundo: null,
    aceitaLink: true,
  },
] as const;

export type SlotChave = (typeof SLOTS)[number]["chave"];
export const CHAVES_SLOT = SLOTS.map((s) => s.chave) as [
  SlotChave,
  ...SlotChave[],
];

export const LIMITE_PNG = 2 * 1024 * 1024;
export const LIMITE_ARQUIVO = 50 * 1024 * 1024;

export function slotDe(chave: string) {
  return SLOTS.find((s) => s.chave === chave);
}

/** Extensão em minúsculas, sem o ponto ("" se não tiver). */
export function extensaoDe(nome: string) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(nome.trim());
  return m ? m[1].toLowerCase() : "";
}

/** O nome do arquivo serve para esta posição? Devolve o motivo quando não serve. */
export function validarArquivoDoSlot(
  chave: string,
  nome: string,
  tamanho: number,
): string | null {
  const slot = slotDe(chave);
  if (!slot) return "Posição inválida.";
  const ext = extensaoDe(nome);
  if (!(slot.exts as readonly string[]).includes(ext))
    return `Esta posição aceita ${slot.exts.map((e) => e.toUpperCase()).join(", ")}.`;
  const limite = ext === "png" ? LIMITE_PNG : LIMITE_ARQUIVO;
  if (tamanho > limite)
    return `O arquivo passou de ${Math.round(limite / 1024 / 1024)} MB.`;
  return null;
}

export type ItemKit = {
  id: string;
  slot: SlotChave;
  nome: string;
  caminho: string | null;
  link: string | null;
};

/**
 * Ordem de preferência das versões do logo para um fundo claro ou escuro:
 * sobre fundo escuro, o negativo (claro) primeiro; sobre fundo claro, o positivo.
 */
export function ordemDeLogo(fundoEscuro: boolean): SlotChave[] {
  return fundoEscuro
    ? ["negativo", "principal", "horizontal", "positivo", "vertical", "icone"]
    : ["positivo", "principal", "horizontal", "negativo", "vertical", "icone"];
}
