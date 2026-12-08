/** Referências (links e arquivos) anexadas a um pedido ou a uma peça. */
export type Referencia = {
  id: string;
  pedido_id: string;
  peca_id: string | null;
  tipo: "link" | "arquivo";
  titulo: string;
  url: string | null;
  tamanho: number | null;
  caminho: string | null;
  tipo_mime: string | null;
  criado_em: string;
};

export const LIMITE_REFERENCIA = 50 * 1024 * 1024;

/** Aceita só http(s); devolve a URL normalizada ou null. Texto sem protocolo ganha https://. */
export function normalizarLink(texto: string): string | null {
  const t = texto.trim();
  if (!t || /\s/.test(t)) return null;
  const comProtocolo = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(comProtocolo);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString().length <= 2000 ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Título curto de um link: o domínio, sem "www.". */
export function tituloDoLink(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.slice(0, 60);
  }
}

/** Lê links de um texto (um por linha, ou separados por espaço/vírgula). Ignora o que não for link. */
export function lerLinks(texto: string): {
  validos: string[];
  invalidos: string[];
} {
  const partes = texto
    .split(/[\n,;]+/)
    .flatMap((l) => l.trim().split(/\s+/))
    .filter(Boolean);
  const validos: string[] = [];
  const invalidos: string[] = [];
  for (const p of partes) {
    const u = normalizarLink(p);
    if (!u) invalidos.push(p);
    else if (!validos.includes(u)) validos.push(u);
  }
  return { validos, invalidos };
}
