/** Como mostrar um arquivo: miniatura de imagem, de vídeo, ícone de PDF ou de outro tipo. */
export type TipoArquivo = "imagem" | "video" | "pdf" | "outro";

export function extensao(nome: string): string {
  const i = nome.lastIndexOf(".");
  return i > 0 && i < nome.length - 1
    ? nome
        .slice(i + 1)
        .toLowerCase()
        .slice(0, 5)
    : "";
}

const IMAGENS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "bmp",
  "svg",
]);
const VIDEOS = new Set(["mp4", "mov", "webm", "m4v"]);

export function tipoDeArquivo(
  mime: string | null | undefined,
  nome: string,
): TipoArquivo {
  const m = (mime ?? "").toLowerCase();
  const ext = extensao(nome);
  if (m.startsWith("image/") || IMAGENS.has(ext)) return "imagem";
  if (m.startsWith("video/") || VIDEOS.has(ext)) return "video";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  return "outro";
}

/** Dia, mês e hora em São Paulo: "08/12 17:16". */
export function dataHoraBr(iso: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}/${p("month")} ${p("hour")}:${p("minute")}`;
}

/** O que o visualizador mostra de cada arquivo. `url` é um link assinado para ver; `baixar`, o endereço do download. */
export type ItemArquivo = {
  id: string;
  nome: string;
  url: string | null;
  baixar: string;
  tipo: TipoArquivo;
  detalhe?: string;
  /** Nome de quem enviou, mostrado como iniciais no canto do cartão. */
  autor?: string;
  selo?: { texto: string; classe: string };
  /** Algo a mais embaixo da miniatura (ex.: botão de remover), montado no servidor. */
  extra?: React.ReactNode;
};

/** "Marcelo Bias" → "MB"; "ana" → "A". */
export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
