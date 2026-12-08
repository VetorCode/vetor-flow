import { criarClienteServidor } from "@/lib/supabase/server";

/** Links assinados (1 hora) para ver arquivos do Storage; uma chamada só para vários caminhos. */
export async function assinarCaminhos(
  caminhos: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unicos = [...new Set(caminhos.filter((c): c is string => Boolean(c)))];
  const mapa = new Map<string, string>();
  if (!unicos.length) return mapa;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.storage
    .from("arquivos")
    .createSignedUrls(unicos, 3600);
  for (const d of data ?? [])
    if (d.path && d.signedUrl) mapa.set(d.path, d.signedUrl);
  return mapa;
}
