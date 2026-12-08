import { describe, expect, it } from "vitest";
import { lerDinheiro, competenciaAtual, dataBr, diasParaFim, dinheiro, nomeCompetencia, situacaoFranquia } from "./contratos";

describe("contratos", () => {
  it("competência usa o fuso de São Paulo", () => {
    expect(competenciaAtual(new Date("2026-12-01T01:00:00Z"))).toBe("2026-11"); // 22h do dia 30 em SP
    expect(competenciaAtual(new Date("2026-12-01T12:00:00Z"))).toBe("2026-12");
  });

  it("nomes e datas em português", () => {
    expect(nomeCompetencia("2026-12")).toBe("dez/2026");
    expect(nomeCompetencia("vigencia")).toBe("vigência");
    expect(dataBr("2026-10-01")).toBe("01/10/2026");
    expect(dataBr(null)).toBe("—");
    expect(dinheiro(3500)).toMatch(/3\.500,00/);
    expect(dinheiro(null)).toBe("—");
  });

  it("situação da franquia", () => {
    expect(situacaoFranquia({ excedente: 0, excedente_autorizado: 0, em_alerta: false })).toBe("ok");
    expect(situacaoFranquia({ excedente: 0, excedente_autorizado: 0, em_alerta: true })).toBe("alerta");
    expect(situacaoFranquia({ excedente: 2, excedente_autorizado: 1, em_alerta: true })).toBe("excedente");
    expect(situacaoFranquia({ excedente: 2, excedente_autorizado: 2, em_alerta: true })).toBe("autorizado");
  });

  it("dias para o fim da vigência", () => {
    const hoje = new Date("2026-12-08T15:00:00Z");
    expect(diasParaFim("2026-12-31", hoje)).toBe(23);
    expect(diasParaFim(null, hoje)).toBeNull();
    expect(diasParaFim("2026-12-01", hoje)).toBeLessThan(0);
  });

  it("lê dinheiro digitado", () => {
    expect(lerDinheiro("3500")).toBe(3500);
    expect(lerDinheiro("3.500,50")).toBe(3500.5);
    expect(lerDinheiro("R$ 3500,5")).toBe(3500.5);
    expect(lerDinheiro("3500.50")).toBe(3500.5);
    expect(lerDinheiro("")).toBeNull();
    expect(lerDinheiro("abc")).toBeNaN();
    expect(lerDinheiro("-5")).toBeNaN();
  });
});
