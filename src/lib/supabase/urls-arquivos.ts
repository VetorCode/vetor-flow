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

/** Links assinados que baixam o arquivo (com o nome original) em vez de abri-lo no navegador. */
export async function assinarParaBaixar(
  arquivos: { caminho: string; nome: string }[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (!arquivos.length) return mapa;
  const supabase = await criarClienteServidor();
  await Promise.all(
    arquivos.map(async ({ caminho, nome }) => {
      const { data } = await supabase.storage
        .from("arquivos")
        .createSignedUrl(caminho, 3600, { download: nome });
      if (data?.signedUrl) mapa.set(caminho, data.signedUrl);
    }),
  );
  return mapa;
}
