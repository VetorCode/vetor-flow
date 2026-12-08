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
