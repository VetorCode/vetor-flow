/** Iniciais para o avatar: "Marina Costa" → "MC". */
export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

/** Endereço curto da agência a partir do nome: "Vetor Digital Ltda." → "vetor-digital-ltda". */
export function gerarSlug(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** Aceita só caminhos internos ("/x"), para não virar redirecionamento aberto. */
export function caminhoSeguro(valor: unknown, padrao = "/") {
  if (typeof valor !== "string") return padrao;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return padrao;
  return valor;
}

/**
 * Do endereço de volta que o Supabase põe nos e-mails ({{ .RedirectTo }}, ex.:
 * https://app/auth/callback?proximo=%2Fconvite%2Fx), tira só o caminho interno do ?proximo=.
 */
export function proximoDaVolta(volta: unknown, padrao = "/") {
  if (typeof volta !== "string" || !volta) return padrao;
  try {
    const url = new URL(volta, "https://local.invalid");
    return caminhoSeguro(url.searchParams.get("proximo"), padrao);
  } catch {
    return padrao;
  }
}

/** Nome de arquivo seguro para o Storage: "Logo Café (final).PNG" → "logo-cafe-final.png". */
export function nomeDeArquivoSeguro(nomeOriginal: string) {
  const nome = nomeOriginal.split(/[\\/]/).pop() ?? "";
  const ponto = nome.lastIndexOf(".");
  const base = ponto > 0 ? nome.slice(0, ponto) : nome;
  const ext = ponto > 0 ? nome.slice(ponto + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) : "";
  const limpo = gerarSlug(base).slice(0, 80) || "arquivo";
  return ext ? `${limpo}.${ext}` : limpo;
}

/** Tamanho legível: 1536 → "1,5 KB". */
export function tamanhoLegivel(bytes: number | null | undefined) {
  if (bytes == null) return "";
  const un = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < un.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: i ? 1 : 0 })} ${un[i]}`;
}
