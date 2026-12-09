import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { paletaDoCliente, type Paleta } from "./cores";

/**
 * Identidade visual do relatório, em duas partes:
 * - agência: logo e cor definidos em Configurações > Identidade (agencias.marca);
 * - cliente: cor e logo da ficha do cliente (abas Marca e Arquivos).
 * Logo: PNG ou JPG (SVG e WebP não entram no PDF). Tudo é lido na hora, então
 * mudanças na ficha ou nas configurações aparecem sozinhas.
 */

export type MarcaVisual = { paleta: Paleta; logo: string | null };
export type Identidade = {
  cliente: MarcaVisual;
  agencia: MarcaVisual;
};

const TIPOS = ["image/png", "image/jpeg"];
const LIMITE = 1_500_000;

function clienteDeServico(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && chave
    ? createClient(url, chave, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
}

async function baixarImagem(
  banco: SupabaseClient,
  caminho: string,
  mime: string,
): Promise<string | null> {
  if (!TIPOS.includes(mime)) return null;
  const { data } = await banco.storage.from("arquivos").download(caminho);
  if (!data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  if (bytes.length > LIMITE) return null;
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

export function mimeDoCaminho(caminho: string) {
  return /\.png$/i.test(caminho)
    ? "image/png"
    : /\.jpe?g$/i.test(caminho)
      ? "image/jpeg"
      : "";
}

export async function carregarIdentidade(
  banco: SupabaseClient,
  clienteId: string,
): Promise<Identidade> {
  const [{ data: marca }, { data: arquivos }, { data: cli }] =
    await Promise.all([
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
      banco
        .from("clientes")
        .select("agencia_id")
        .eq("id", clienteId)
        .maybeSingle(),
    ]);

  let logoCliente: string | null = null;
  for (const a of arquivos ?? []) {
    if (a.tamanho && Number(a.tamanho) > LIMITE) continue;
    logoCliente = await baixarImagem(
      banco,
      a.caminho as string,
      String(a.tipo_mime ?? ""),
    );
    if (logoCliente) break;
  }

  let corAgencia: string | null = null;
  let logoAgencia: string | null = null;
  if (cli?.agencia_id) {
    const { data: ag } = await banco
      .from("agencias")
      .select("marca")
      .eq("id", cli.agencia_id)
      .maybeSingle();
    const m = (ag?.marca ?? {}) as {
      cor_destaque?: string;
      logo_caminho?: string;
    };
    corAgencia = m.cor_destaque ?? null;
    if (m.logo_caminho && m.logo_caminho.startsWith(`${cli.agencia_id}/`)) {
      // o cliente do portal não lê a pasta da agência: o servidor lê só esta imagem
      logoAgencia = await baixarImagem(
        clienteDeServico() ?? banco,
        m.logo_caminho,
        mimeDoCaminho(m.logo_caminho),
      );
    }
  }

  return {
    cliente: {
      paleta: paletaDoCliente((marca?.cores as string[] | null) ?? []),
      logo: logoCliente,
    },
    agencia: { paleta: paletaDoCliente([corAgencia]), logo: logoAgencia },
  };
}
