import { describe, expect, it } from "vitest";
import { COR_PADRAO, contraste, normalizarHex, paletaDoCliente } from "./cores";

describe("cores da identidade", () => {
  it("aceita #RGB e #RRGGBB e recusa o resto", () => {
    expect(normalizarHex("#ABC")).toBe("#aabbcc");
    expect(normalizarHex(" #0E7C74 ")).toBe("#0e7c74");
    expect(normalizarHex("azul")).toBeNull();
    expect(normalizarHex(null)).toBeNull();
  });
  it("sem cor válida usa a cor padrão", () => {
    expect(paletaDoCliente(["azul", null]).capa).toBe(COR_PADRAO);
  });
  it("usa a primeira cor válida como capa", () => {
    expect(paletaDoCliente(["x", "#c0392b", "#000000"]).capa).toBe("#c0392b");
  });
  it("cor clara ganha acento escuro legível e texto escuro na capa", () => {
    const p = paletaDoCliente(["#ffe14d"]);
    expect(p.sobreCapa).toBe("#111827");
    expect(contraste(p.acento, "#ffffff")).toBeGreaterThanOrEqual(3);
  });
  it("cor escura ganha acento claro para o tema escuro", () => {
    const p = paletaDoCliente(["#10223a"]);
    expect(p.sobreCapa).toBe("#ffffff");
    expect(contraste(p.acentoEscuro, "#16181d")).toBeGreaterThanOrEqual(3);
  });
});
