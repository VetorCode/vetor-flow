/** Cálculos de cor da identidade do cliente (funções puras). */

export type Paleta = {
  /** Cor principal do cliente: fundo da capa. */
  capa: string;
  /** Texto sobre a capa (branco ou quase preto, conforme o contraste). */
  sobreCapa: string;
  /** Cor dos gráficos e destaques sobre fundo branco. */
  acento: string;
  /** Acento em versão clara (tema escuro da tela). */
  acentoEscuro: string;
  /** Fundo suave para caixas de destaque. */
  suave: string;
  /** Texto de títulos em caixas suaves. */
  forte: string;
};

export const COR_PADRAO = "#0e7c74";

const HEX = /^#[0-9a-fA-F]{6}$/;

export function normalizarHex(c: string | null | undefined): string | null {
  if (!c) return null;
  const t = c.trim();
  if (HEX.test(t)) return t.toLowerCase();
  const curto = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(t);
  return curto
    ? `#${curto[1]}${curto[1]}${curto[2]}${curto[2]}${curto[3]}${curto[3]}`.toLowerCase()
    : null;
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}
function hex(c: number[]) {
  return `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
/** Mistura `a` com `b` (0 = só a, 1 = só b). */
export function misturar(a: string, b: string, t: number) {
  const x = rgb(a);
  const y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * t));
}
function luminancia(h: string) {
  const [r, g, b] = rgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Razão de contraste (1 a 21) entre duas cores. */
export function contraste(a: string, b: string) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** A primeira cor válida da lista da marca; sem nenhuma, a cor padrão do sistema. */
export function paletaDoCliente(cores: (string | null | undefined)[]): Paleta {
  const base =
    cores.map(normalizarHex).find((c): c is string => !!c) ?? COR_PADRAO;
  // acento legível sobre branco: escurece até ter contraste mínimo de 3:1
  let acento = base;
  for (let i = 0; i < 8 && contraste(acento, "#ffffff") < 3; i++)
    acento = misturar(acento, "#000000", 0.15);
  // versão para fundo escuro: clareia até 3:1 sobre quase preto
  let acentoEscuro = base;
  for (let i = 0; i < 8 && contraste(acentoEscuro, "#16181d") < 3; i++)
    acentoEscuro = misturar(acentoEscuro, "#ffffff", 0.15);
  return {
    capa: base,
    sobreCapa:
      contraste(base, "#ffffff") >= contraste(base, "#111827")
        ? "#ffffff"
        : "#111827",
    acento,
    acentoEscuro,
    suave: misturar(acento, "#ffffff", 0.9),
    forte: misturar(acento, "#000000", 0.35),
  };
}

/** Luminância relativa (0 a 1) de um pixel RGB. */
export function luminanciaRGB(r: number, g: number, b: number) {
  const [x, y, z] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

const razao = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * Fundo para a caixa do logo, de modo que ele sempre apareça. Recebe a luminância dos
 * pixels visíveis do logo e a cor da capa onde ele vai ficar. Prefere deixar o logo direto
 * sobre a capa; se parte dele sumir ali (ex.: logo branco em capa clara), usa caixa branca ou escura.
 */
export function fundoParaLogo(lums: number[], capa: string): string {
  if (!lums.length) return "#ffffff";
  const lumCapa = luminancia(capa);
  const visivel = (fundoLum: number) =>
    lums.filter((l) => razao(l, fundoLum) >= 2).length / lums.length;
  const transparente = visivel(lumCapa);
  if (transparente >= 0.9) return "transparent";
  const branco = visivel(1);
  const escuro = visivel(luminancia("#111827"));
  const melhor = branco >= escuro ? ["#ffffff", branco] : ["#111827", escuro];
  return transparente > (melhor[1] as number)
    ? "transparent"
    : (melhor[0] as string);
}
