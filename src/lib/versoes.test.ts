import { describe, expect, it } from "vitest";
import { ESTADO_VERSAO, COR_ESTADO_VERSAO, tamanhoLegivel, textoRodadas } from "./versoes";

describe("versões", () => {
  it("todo estado tem rótulo e cor", () => {
    expect(Object.keys(COR_ESTADO_VERSAO).sort()).toEqual(Object.keys(ESTADO_VERSAO).sort());
  });

  it("tamanho legível", () => {
    expect(tamanhoLegivel(null)).toBe("");
    expect(tamanhoLegivel(512)).toBe("512 B");
    expect(tamanhoLegivel(340 * 1024)).toBe("340 KB");
    expect(tamanhoLegivel(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });

  it("rodadas de ajuste", () => {
    expect(textoRodadas(0, 2)).toBeNull();
    expect(textoRodadas(1, 2)).toBe("Rodada de ajuste 1 de 2");
    expect(textoRodadas(2, 2)).toBe("Rodada de ajuste 2 de 2");
    expect(textoRodadas(3, 2)).toBe("3ª rodada de ajuste (1 acima do combinado)");
  });
});
