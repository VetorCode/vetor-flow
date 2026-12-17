import { contraste, misturar, normalizarHex } from "@/lib/relatorio/cores";

export const TEXTURAS_ASSINATURA = ["nenhuma", "contorno", "padrao"] as const;
export type TexturaAssinatura = (typeof TEXTURAS_ASSINATURA)[number];
export type ModeloAssinatura = { cor: string; nome: string };

export const LAYOUTS_ASSINATURA = ["editorial", "cartao", "faixa", "minimo"] as const;
export type LayoutAssinatura = (typeof LAYOUTS_ASSINATURA)[number];
export const NOMES_DOS_LAYOUTS: Record<LayoutAssinatura, string> = {
  editorial: "Editorial",
  cartao: "Cartão",
  faixa: "Faixa",
  minimo: "Mínima",
};

export function layoutDaAssinatura(valor: unknown): LayoutAssinatura {
  return LAYOUTS_ASSINATURA.find((layout) => layout === valor) ?? "editorial";
}

const branco = "#ffffff";

export function fundoDaAssinatura(valor?: string | null) {
  const cor = normalizarHex(valor);
  return cor && contraste(cor, "#666666") >= 4.5 ? cor : branco;
}

function nomeDaCor(cor: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  if (Math.max(r, g, b) - Math.min(r, g, b) < 16) return "Cinza";
  if (g >= r && g >= b) return "Verde";
  if (r > b && g > r * 0.62) return "Amarelo";
  if (b >= r) return "Azul";
  return b > g ? "Roxo" : "Rosado";
}

export function modelosDaAssinatura(paleta: string[], coresDoLogo: string[], atual?: string | null) {
  const modelos: ModeloAssinatura[] = [{ cor: branco, nome: "Branco" }];
  for (const valor of [...paleta, ...coresDoLogo, "#487454", "#d59921"]) {
    const cor = normalizarHex(valor);
    if (!cor) continue;
    const nome = nomeDaCor(cor);
    const fundo = fundoDaAssinatura(misturar(cor, branco, 0.84));
    if (modelos.some((modelo) => modelo.nome === nome || modelo.cor === fundo)) continue;
    modelos.push({ cor: fundo, nome });
    if (modelos.length === 3) break;
  }

  const salvo = fundoDaAssinatura(atual);
  if (!modelos.some((modelo) => modelo.cor === salvo)) modelos.push({ cor: salvo, nome: "Fundo salvo" });
  return modelos;
}

/** Só os modelos com uma faixa própria para o logo recebem textura. */
export function usaTextura(layout: LayoutAssinatura) {
  return layout === "editorial" || layout === "faixa";
}

/** Escurece a cor até ela ser legível como texto sobre o fundo. */
export function corLegivel(cor: string, fundo: string) {
  let legivel = cor;
  for (let i = 0; i < 12 && contraste(legivel, fundo) < 4.5; i++) legivel = misturar(legivel, "#000000", 0.15);
  return legivel;
}

/** Branco ou quase preto, o que tiver mais contraste sobre a cor. */
export function corSobre(cor: string) {
  return contraste(cor, branco) >= contraste(cor, "#111827") ? branco : "#111827";
}

const distancia = (a: string, b: string) =>
  [1, 3, 5].reduce((soma, i) => soma + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);

/** Cores da marca que funcionam como destaque: distintas entre si e visíveis sobre branco. */
export function destaquesDaAssinatura(paleta: string[], coresDoLogo: string[], automatica: string, atual?: string | null) {
  const destaques: string[] = [];
  const salva = normalizarHex(atual);
  if (salva) destaques.push(salva);
  for (const valor of [...paleta, ...coresDoLogo]) {
    const cor = normalizarHex(valor);
    if (!cor || contraste(cor, branco) < 1.8) continue;
    if ([automatica, ...destaques].some((outra) => distancia(outra, cor) < 48)) continue;
    destaques.push(cor);
    if (destaques.length === 5) break;
  }
  return destaques;
}
