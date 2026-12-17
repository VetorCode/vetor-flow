import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { coresDaImagemDaAssinatura, texturasDaAssinatura } from "./assinatura-arte";
import { modelosDaAssinatura } from "./assinatura-modelo";

describe("modelos da assinatura derivados da marca", () => {
  it("gera fundos claros a partir das cores visíveis do kit", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><path fill="#d19822" d="M5 5h32v70H5z"/><path fill="#345952" d="M43 5h32v70H43z"/></svg>');
    const cores = await coresDaImagemDaAssinatura(await sharp(svg).png().toBuffer());
    expect(cores).toContain("#d19822");
    expect(cores).toContain("#345952");
    expect(modelosDaAssinatura([], cores).map(({ nome }) => nome)).toEqual(["Branco", "Amarelo", "Verde"]);
  });

  it("gera o contorno transparente e o mosaico repetido a partir do ícone", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="20" fill="#d19822"/></svg>');
    const resultado = await texturasDaAssinatura(await sharp(svg).png().toBuffer(), "#345952");
    const contorno = await sharp(resultado.contorno).raw().toBuffer({ resolveWithObject: true });
    const mosaico = await sharp(resultado.padrao).raw().toBuffer({ resolveWithObject: true });
    const pixel = (imagem: typeof contorno, x: number, y: number) => imagem.data[(y * imagem.info.width + x) * 4 + 3];
    expect(contorno.info).toMatchObject({ width: 64, height: 64, channels: 4 });
    expect(mosaico.info).toMatchObject({ width: 128, height: 80, channels: 4 });
    expect(pixel(contorno, 32, 32)).toBe(0);
    expect(pixel(mosaico, 32, 32)).toBeGreaterThan(0);
    expect(pixel(mosaico, 96, 48)).toBeGreaterThan(0);
    expect(contorno.data.some((valor, i) => i % 4 === 3 && valor > 0)).toBe(true);
  });
});
