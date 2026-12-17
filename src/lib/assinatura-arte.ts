import { createRequire } from "node:module";
import sharp from "sharp";
import type * as OpenCV from "@techstark/opencv-js";

const carregarModulo = createRequire(import.meta.url);
function obterOpenCV() {
  return carregarModulo("@techstark/opencv-js") as Promise<typeof OpenCV>;
}

export async function coresDaImagemDaAssinatura(bytes: Buffer) {
  const { data, info } = await sharp(bytes, { limitInputPixels: 16_000_000 })
    .resize(80, 80, { fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cv = await obterOpenCV();
  const rgba = cv.matFromArray(info.height, info.width, cv.CV_8UC4, data);
  const rgb = new cv.Mat();
  const hsv = new cv.Mat();

  try {
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);
    const grupos = new Map<number, { quantidade: number; r: number; g: number; b: number }>();
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      if (data[i + 3] < 192 || hsv.data[j + 1] < 44 || hsv.data[j + 2] < 32) continue;
      const matiz = Math.round(hsv.data[j] / 15) % 12;
      const grupo = grupos.get(matiz) ?? { quantidade: 0, r: 0, g: 0, b: 0 };
      grupo.quantidade++;
      grupo.r += data[i];
      grupo.g += data[i + 1];
      grupo.b += data[i + 2];
      grupos.set(matiz, grupo);
    }
    return [...grupos.values()].filter((grupo) => grupo.quantidade >= 8)
      .sort((a, b) => b.quantidade - a.quantidade)
      .map(({ quantidade, r, g, b }) =>
        "#" + [r, g, b].map((canal) => Math.round(canal / quantidade).toString(16).padStart(2, "0")).join(""));
  } finally {
    hsv.delete();
    rgb.delete();
    rgba.delete();
  }
}

export async function texturasDaAssinatura(bytes: Buffer, cor: string) {
  const lado = 64;
  const { data } = await sharp(bytes, { limitInputPixels: 16_000_000 }).trim()
    .resize(48, 48, { fit: "contain", background: "#00000000" })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background: "#00000000" })
    .toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cv = await obterOpenCV();
  const mascara = new Uint8Array(lado * lado);
  for (let i = 0; i < mascara.length; i++) mascara[i] = data[i * 4 + 3];
  const alfa = cv.matFromArray(lado, lado, cv.CV_8UC1, mascara);
  const contorno = new cv.Mat();
  const canais = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));

  try {
    cv.Canny(alfa, contorno, 40, 120);

    async function marca(mascara: Uint8Array, opacidade: number) {
      const pixels = Buffer.alloc(lado * lado * 4);
      for (let i = 0; i < mascara.length; i++) {
        const inicio = i * 4;
        pixels[inicio] = canais[0];
        pixels[inicio + 1] = canais[1];
        pixels[inicio + 2] = canais[2];
        pixels[inicio + 3] = Math.round(mascara[i] * opacidade);
      }
      return sharp(pixels, { raw: { width: lado, height: lado, channels: 4 } }).png().toBuffer();
    }

    const [linha, simbolo] = await Promise.all([marca(contorno.data, 0.20), marca(alfa.data, 0.07)]);
    const mosaico = await sharp({ create: { width: 128, height: 80, channels: 4, background: "#00000000" } })
      .composite([{ input: simbolo, left: 0, top: 0 }, { input: simbolo, left: 64, top: 16 }]).png().toBuffer();
    return { contorno: linha, padrao: mosaico };
  } finally {
    contorno.delete();
    alfa.delete();
  }
}
