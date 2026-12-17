import { createHmac, timingSafeEqual } from "node:crypto";
import sharp from "sharp";

export const BUCKET_FOTOS_ASSINATURA = "avatares";
export const LIMITE_PNG_FOTO = 400 * 1024;

type FotoDaPessoa = { assinatura: string; pessoa: string };

export function caminhoFotoDaAssinatura({ assinatura, pessoa }: FotoDaPessoa) {
  return `${pessoa}/assinaturas/${assinatura}.png`;
}

function assinarReferencia({ assinatura, pessoa }: FotoDaPessoa, segredo: string) {
  return createHmac("sha256", segredo).update(`assinatura-foto:${assinatura}:${pessoa}`).digest();
}

export function urlFotoDaAssinatura(origem: string, foto: FotoDaPessoa, segredo: string) {
  const codigo = assinarReferencia(foto, segredo).toString("hex");
  return `${origem}/api/assinatura-foto/${foto.assinatura}/${foto.pessoa}/${codigo}`;
}

export function referenciaDaFotoValida(foto: FotoDaPessoa, codigo: string, segredo: string) {
  return /^[a-f0-9]{64}$/.test(codigo)
    && timingSafeEqual(assinarReferencia(foto, segredo), Buffer.from(codigo, "hex"));
}

const LADO_FOTO = 200;
const MASCARA_REDONDA = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${LADO_FOTO}" height="${LADO_FOTO}"><circle cx="100" cy="100" r="100" fill="white"/></svg>`,
);

export async function prepararFotoDaAssinatura(bytes: Buffer, circular = false) {
  const imagem = sharp(bytes, { limitInputPixels: 25_000_000 });
  const { format, pages } = await imagem.metadata();
  if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1) {
    throw new Error("Formato de foto inválido.");
  }
  const quadrada = imagem.rotate().resize(LADO_FOTO, LADO_FOTO, { fit: "cover" });
  if (circular) quadrada.composite([{ input: MASCARA_REDONDA, blend: "dest-in" }]);
  return quadrada.png().toBuffer();
}
