import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import {
  fundoParaLogo,
  luminanciaRGB,
  paletaDoCliente,
  type Paleta,
} from "./cores";

/**
 * Identidade visual do relatório, em duas partes:
 * - agência: logo e cor definidos em Configurações > Identidade (agencias.marca);
 * - cliente: cor e logo da ficha do cliente (abas Marca e Arquivos).
 * Logo: PNG ou JPG (SVG e WebP não entram no PDF). Tudo é lido na hora, então
 * mudanças na ficha ou nas configurações aparecem sozinhas.
 */

export type MarcaVisual = {
  paleta: Paleta;
  logo: string | null;
  /** Só o símbolo da marca (quadrado), quando a agência enviou. */
  icone?: string | null;
  /** Fundo da caixa de cada imagem (cor ou "transparent"), escolhido para ela aparecer. */
  fundoLogo?: string;
  fundoIcone?: string;
};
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

/** Luminância dos pixels visíveis da imagem (amostra), para escolher o fundo da caixa. */
async function luminanciasDaImagem(dataUrl: string): Promise<number[]> {
  try {
    const bytes = Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
    const { data, info } = await sharp(bytes)
      .resize(48, 48, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const lums: number[] = [];
    for (let i = 0; i < info.width * info.height; i++) {
      const [r, g, b, a] = [
        data[i * 4],
        data[i * 4 + 1],
        data[i * 4 + 2],
        data[i * 4 + 3],
      ];
      if (a > 40) lums.push(luminanciaRGB(r, g, b));
    }
    return lums;
  } catch {
    return [];
  }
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
  let iconeAgencia: string | null = null;
  if (cli?.agencia_id) {
    const { data: ag } = await banco
      .from("agencias")
      .select("marca")
      .eq("id", cli.agencia_id)
      .maybeSingle();
    const m = (ag?.marca ?? {}) as {
      cor_destaque?: string;
      logo_caminho?: string;
      logos?: { id: string; caminho: string }[];
      logo_principal?: string;
      icone_caminho?: string;
    };
    corAgencia = m.cor_destaque ?? null;
    const pasta = `${cli.agencia_id}/`;
    // o cliente do portal não lê a pasta da agência: o servidor lê só estas imagens
    const leitor = clienteDeServico() ?? banco;
    const lista = m.logos?.length
      ? m.logos
      : m.logo_caminho
        ? [{ id: "antigo", caminho: m.logo_caminho }]
        : [];
    const escolhido =
      lista.find((l) => l.id === m.logo_principal) ?? lista[0] ?? null;
    if (escolhido?.caminho.startsWith(pasta))
      logoAgencia = await baixarImagem(
        leitor,
        escolhido.caminho,
        mimeDoCaminho(escolhido.caminho),
      );
    if (m.icone_caminho?.startsWith(pasta))
      iconeAgencia = await baixarImagem(
        leitor,
        m.icone_caminho,
        mimeDoCaminho(m.icone_caminho),
      );
  }

  const paletaAgencia = paletaDoCliente([corAgencia]);
  // as imagens ficam sobre a capa da agência
  const fundo = async (img: string | null) =>
    img
      ? fundoParaLogo(await luminanciasDaImagem(img), paletaAgencia.capa)
      : undefined;
  const [fundoCliente, fundoAg, fundoIc] = await Promise.all([
    fundo(logoCliente),
    fundo(logoAgencia),
    fundo(iconeAgencia),
  ]);

  return {
    cliente: {
      paleta: paletaDoCliente((marca?.cores as string[] | null) ?? []),
      logo: logoCliente,
      fundoLogo: fundoCliente,
    },
    agencia: {
      paleta: paletaAgencia,
      logo: logoAgencia,
      icone: iconeAgencia,
      fundoLogo: fundoAg,
      fundoIcone: fundoIc,
    },
  };
}
