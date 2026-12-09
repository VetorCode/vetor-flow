import { describe, expect, it } from "vitest";
import {
  COR_PADRAO,
  contraste,
  fundoParaLogo,
  normalizarHex,
  paletaDoCliente,
} from "./cores";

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

describe("fundo da caixa do logo", () => {
  const branco = Array(100).fill(1);
  const escuro = Array(100).fill(0.02);
  it("logo branco em capa escura fica direto na capa", () => {
    expect(fundoParaLogo(branco, "#0e7c74")).toBe("transparent");
  });
  it("logo branco em capa clara ganha caixa escura", () => {
    expect(fundoParaLogo(branco, "#ffe14d")).toBe("#111827");
  });
  it("logo escuro em capa escura ganha caixa branca", () => {
    expect(fundoParaLogo(escuro, "#10223a")).toBe("#ffffff");
  });
  it("logo misto (parte clara, parte escura) escolhe a caixa que mostra mais", () => {
    const misto = [...Array(30).fill(0.03), ...Array(70).fill(1)];
    expect(fundoParaLogo(misto, "#ffffff")).toBe("#111827");
  });
});
