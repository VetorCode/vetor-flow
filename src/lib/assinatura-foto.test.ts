import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  caminhoFotoDaAssinatura, LIMITE_PNG_FOTO, prepararFotoDaAssinatura, referenciaDaFotoValida,
  urlFotoDaAssinatura,
} from "./assinatura-foto";
import { erroDaFotoDaAssinatura } from "./assinatura-foto-formato";

describe("foto da assinatura", () => {
  it("recorta um JPEG para um PNG quadrado e remove os metadados", async () => {
    const jpeg = await sharp({
      create: { width: 480, height: 320, channels: 3, background: "#244b48" },
    }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const png = await prepararFotoDaAssinatura(jpeg);
    const metadata = await sharp(png).metadata();

    expect(metadata).toMatchObject({ format: "png", width: 200, height: 200 });
    expect(metadata.exif).toBeUndefined();
    expect(png.length).toBeLessThan(LIMITE_PNG_FOTO);
  });

  it("gera PNG redondo com cantos transparentes para o e-mail", async () => {
    const entrada = await sharp({
      create: { width: 240, height: 360, channels: 3, background: "#244b48" },
    }).jpeg().toBuffer();
    const png = await prepararFotoDaAssinatura(entrada, true);
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });

    expect(info).toMatchObject({ width: 200, height: 200, channels: 4 });
    expect(data[3]).toBe(0);
    expect(data[(100 * info.width + 100) * 4 + 3]).toBe(255);
  });

  it("recusa SVG, arquivo disfarçado e mídia acima do limite", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(prepararFotoDaAssinatura(svg)).rejects.toThrow("Formato de foto inválido.");
    await expect(prepararFotoDaAssinatura(Buffer.from("arquivo de texto"))).rejects.toThrow();
    expect(erroDaFotoDaAssinatura(new File([new Uint8Array(3 * 1024 * 1024 + 1)], "foto.png", {
      type: "image/png",
    }))).toBe("A foto precisa ter até 3 MB.");
  });

  it("vincula a URL à pessoa e à assinatura", () => {
    const foto = { assinatura: randomUUID(), pessoa: randomUUID() };
    const segredo = randomUUID();
    const url = urlFotoDaAssinatura("https://flow.example", foto, segredo);
    const codigo = url.split("/").at(-1)!;

    expect(caminhoFotoDaAssinatura(foto)).toBe(`${foto.pessoa}/assinaturas/${foto.assinatura}.png`);
    expect(referenciaDaFotoValida(foto, codigo, segredo)).toBe(true);
    expect(referenciaDaFotoValida({ ...foto, pessoa: randomUUID() }, codigo, segredo)).toBe(false);
    expect(referenciaDaFotoValida({ ...foto, assinatura: randomUUID() }, codigo, segredo)).toBe(false);
    expect(referenciaDaFotoValida(foto, "abc", segredo)).toBe(false);
  });
});
