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
