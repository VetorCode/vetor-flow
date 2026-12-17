import path from "node:path";
import sharp from "sharp";

/** Pinta um ícone monocromático: a forma e as bordas suavizadas estão no canal alfa. */
export async function iconeColorido(arquivo: string, cor: string) {
  const [r, g, b] = [0, 2, 4].map((inicio) => parseInt(cor.slice(inicio, inicio + 2), 16));
  const { data, info: { width, height } } = await sharp(path.join(process.cwd(), "public", "assinatura", arquivo))
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}
