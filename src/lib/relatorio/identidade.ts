import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { ordemDeLogo } from "@/lib/kit-marca";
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
  const [{ data: marca }, { data: cli }] = await Promise.all([
    banco
      .from("cliente_marca")
      .select("cores")
      .eq("cliente_id", clienteId)
      .maybeSingle(),
    banco
      .from("clientes")
      .select("agencia_id")
      .eq("id", clienteId)
      .maybeSingle(),
  ]);

  let corAgencia: string | null = null;
  let logoCliente: string | null = null;
  let logoAgencia: string | null = null;
  let iconeAgencia: string | null = null;

  const paletaAgencia0 = async () => {
    if (!cli?.agencia_id) return paletaDoCliente([null]);
    const { data: ag } = await banco
      .from("agencias")
      .select("marca")
      .eq("id", cli.agencia_id)
      .maybeSingle();
    corAgencia =
      ((ag?.marca ?? {}) as { cor_destaque?: string }).cor_destaque ?? null;
    return paletaDoCliente([corAgencia]);
  };
  const paletaAgencia = await paletaAgencia0();
  // as imagens ficam sobre a capa da agência: escura pede a versão negativa
  const ordem = ordemDeLogo(paletaAgencia.sobreCapa === "#ffffff").filter(
    (k) => k !== "icone",
  );

  if (cli?.agencia_id) {
    // o cliente do portal não lê o kit da agência: o servidor lê só o kit desta agência e deste cliente
    const leitor = clienteDeServico() ?? banco;
    const { data: linhas } = await leitor
      .from("marca_arquivos")
      .select("cliente_id, slot, caminho, tipo_mime")
      .eq("agencia_id", cli.agencia_id)
      .or(`cliente_id.is.null,cliente_id.eq.${clienteId}`)
      .is("excluido_em", null)
      .not("caminho", "is", null);
    const kit = (dono: string | null) =>
      new Map(
        (linhas ?? [])
          .filter((l) => (l.cliente_id ?? null) === dono)
          .map((l) => [l.slot as string, l]),
      );
    const escolher = async (
      itens: Map<string, { caminho: unknown; tipo_mime: unknown }>,
      chaves: string[],
    ) => {
      for (const k of chaves) {
        const l = itens.get(k);
        if (!l) continue;
        const img = await baixarImagem(
          leitor,
          l.caminho as string,
          String(l.tipo_mime ?? "") || mimeDoCaminho(l.caminho as string),
        );
        if (img) return img;
      }
      return null;
    };
    const kitAgencia = kit(null);
    logoCliente = await escolher(kit(clienteId), ordem);
    logoAgencia = await escolher(kitAgencia, ordem);
    iconeAgencia = await escolher(kitAgencia, ["icone"]);
  }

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
