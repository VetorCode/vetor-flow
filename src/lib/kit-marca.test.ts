import { describe, expect, it } from "vitest";
import {
  SLOTS,
  extensaoDe,
  ordemDeLogo,
  validarArquivoDoSlot,
} from "./kit-marca";

describe("kit de marca", () => {
  it("tem as oito posições do padrão", () => {
    expect(SLOTS.map((s) => s.chave)).toEqual([
      "principal",
      "vertical",
      "horizontal",
      "icone",
      "negativo",
      "positivo",
      "vetor",
      "manual",
    ]);
  });
  it("lê a extensão", () => {
    expect(extensaoDe("Logo Final.PNG")).toBe("png");
    expect(extensaoDe("sem-extensao")).toBe("");
  });
  it("logos só aceitam PNG de até 2 MB", () => {
    expect(validarArquivoDoSlot("principal", "a.png", 1000)).toBeNull();
    expect(validarArquivoDoSlot("principal", "a.jpg", 1000)).toMatch(/PNG/);
    expect(validarArquivoDoSlot("icone", "a.png", 3 * 1024 * 1024)).toMatch(
      /2 MB/,
    );
  });
  it("vetor aceita AI, CDR, EPS, SVG e PDF; manual só PDF", () => {
    for (const e of ["ai", "cdr", "eps", "svg", "pdf"])
      expect(validarArquivoDoSlot("vetor", `x.${e}`, 5_000_000)).toBeNull();
    expect(validarArquivoDoSlot("vetor", "x.png", 10)).not.toBeNull();
    expect(validarArquivoDoSlot("manual", "x.pdf", 10)).toBeNull();
    expect(validarArquivoDoSlot("manual", "x.ai", 10)).not.toBeNull();
  });
  it("sobre fundo escuro prefere o negativo; sobre claro, o positivo", () => {
    expect(ordemDeLogo(true)[0]).toBe("negativo");
    expect(ordemDeLogo(false)[0]).toBe("positivo");
  });
});
