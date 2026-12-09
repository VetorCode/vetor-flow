import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { paletaDoCliente, type Paleta } from "./cores";

/**
 * Identidade visual do cliente no relatório: cor e logo vêm da ficha do cliente
 * (aba Marca e Arquivos), então mudam sozinhas quando a ficha muda.
 * Logo: o arquivo mais recente da categoria "logo" em PNG ou JPG (SVG e WebP não entram no PDF).
 */

export type Identidade = {
  paleta: Paleta;
  /** Imagem em data URL (para a tela e para o PDF), ou null. */
  logo: string | null;
};

const TIPOS = ["image/png", "image/jpeg"];
const LIMITE = 1_500_000;

export async function carregarIdentidade(
  banco: SupabaseClient,
  clienteId: string,
): Promise<Identidade> {
  const [{ data: marca }, { data: arquivos }] = await Promise.all([
    banco
      .from("cliente_marca")
      .select("cores")
      .eq("cliente_id", clienteId)
      .maybeSingle(),
    banco
      .from("arquivos_cliente")
      .select("caminho, tipo_mime, tamanho")
      .eq("cliente_id", clienteId)
      .eq("categoria", "logo")
      .is("excluido_em", null)
      .order("criado_em", { ascending: false })
      .limit(5),
  ]);
  const paleta = paletaDoCliente((marca?.cores as string[] | null) ?? []);

  let logo: string | null = null;
  for (const a of arquivos ?? []) {
    const mime = String(a.tipo_mime ?? "");
    if (!TIPOS.includes(mime) || (a.tamanho && Number(a.tamanho) > LIMITE))
      continue;
    const { data } = await banco.storage
      .from("arquivos")
      .download(a.caminho as string);
    if (!data) continue;
    const bytes = Buffer.from(await data.arrayBuffer());
    if (bytes.length > LIMITE) continue;
    logo = `data:${mime};base64,${bytes.toString("base64")}`;
    break;
  }
  return { paleta, logo };
}
