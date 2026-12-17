import { describe, expect, it } from "vitest";
import { recorteQuadrado } from "./assinatura-recorte";

describe("enquadramento da foto da assinatura", () => {
  it("recorta uma foto vertical pelo centro quando não há rosto", () => {
    expect(recorteQuadrado(200, 300)).toEqual({ x: 0, y: 50, lado: 200 });
  });

  it("acompanha um rosto fora do centro da imagem", () => {
    const recorte = recorteQuadrado(600, 500, { x: 380, y: 60, width: 80, height: 80 });
    expect(recorte).toEqual({ x: 334, y: 22, lado: 172 });
  });

  it("mantém o recorte dentro da imagem quando o rosto está na borda", () => {
    const recorte = recorteQuadrado(400, 600, { x: 330, y: 520, width: 60, height: 60 });
    expect(recorte.lado).toBe(129);
    expect(recorte.x + recorte.lado).toBe(400);
    expect(recorte.y + recorte.lado).toBe(600);
  });
});
