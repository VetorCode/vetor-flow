import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

export type VersaoDoLink = {
  id: string;
  numero: number;
  nome: string;
  tipo_mime: string | null;
  caminho: string;
  observacao: string | null;
  estado: "enviada" | "aprovada" | "ajuste";
  comentario_decisao: string | null;
  decidida_em: string | null;
  decidida_por_nome: string | null;
  arquivos?: {
    id: string;
    nome: string;
    tipo_mime: string | null;
    caminho: string;
  }[];
};

export type DadosDoLink = {
  agencia_id: string;
  agencia: string;
  cliente: string;
  peca: {
    titulo: string;
    plataforma: string | null;
    legenda: string | null;
    data_publicacao: string | null;
    status: string;
    rodadas_usadas: number;
    rodadas_limite: number | null;
  };
  pedido: { numero: number; titulo: string };
  pode_decidir: boolean;
  versoes: VersaoDoLink[];
};

/** Cliente sem sessão: quem abre o link não tem login, só chama as duas funções do link. */
export function clienteAnonimo() {
  const { url, chave } = supabaseEnv();
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const FORMATO_TOKEN = /^[0-9a-f]{64}$/;
export const tokenPlausivel = (t: string) => FORMATO_TOKEN.test(t);

export async function lerLink(token: string): Promise<DadosDoLink | null> {
  if (!tokenPlausivel(token)) return null;
  const { data, error } = await clienteAnonimo().rpc("link_aprovacao_ver", {
    p_token: token,
  });
  if (error || !data) return null;
  return data as DadosDoLink;
}

/**
 * Links de visualização (1 hora) dos arquivos do link. Só roda depois de o banco ter confirmado o
 * código, e só para os caminhos que ele devolveu. Usa a chave de serviço, que fica só no servidor.
 * Sem a chave configurada, a página mostra a peça sem a prévia.
 */
export async function assinarArquivosDoLink(
  caminhos: string[],
): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave || !caminhos.length) return mapa;
  const servico = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await servico.storage
    .from("arquivos")
    .createSignedUrls(caminhos, 3600);
  for (const d of data ?? [])
    if (d.path && d.signedUrl) mapa.set(d.path, d.signedUrl);
  return mapa;
}
