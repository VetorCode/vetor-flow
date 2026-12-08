import { describe, expect, it } from "vitest";
import { faltaEntregar } from "./entregas";

describe("faltaEntregar", () => {
  it("etapa sem entrega nunca falta nada", () => {
    expect(faltaEntregar("nenhuma", null, false)).toBeNull();
  });
  it("briefing pede objetivo e mensagem principal", () => {
    expect(faltaEntregar("briefing", null, false)).toMatch(/objetivo/);
    expect(faltaEntregar("briefing", { objetivo: "Divulgar" }, false)).toMatch(
      /mensagem principal/,
    );
    expect(
      faltaEntregar(
        "briefing",
        { objetivo: "  ", mensagem_principal: "Plantio" },
        false,
      ),
    ).not.toBeNull();
    expect(
      faltaEntregar(
        "briefing",
        { objetivo: "Divulgar", mensagem_principal: "Plantio" },
        false,
      ),
    ).toBeNull();
  });
  it("conteúdo pede o texto", () => {
    expect(faltaEntregar("conteudo", { objetivo: "x" }, false)).toMatch(
      /conteúdo/,
    );
    expect(
      faltaEntregar("conteudo", { conteudo: "Legenda pronta" }, false),
    ).toBeNull();
  });
  it("arquivo pede a versão da própria etapa", () => {
    expect(faltaEntregar("arquivo", null, false)).toMatch(/Envie a versão/);
    expect(faltaEntregar("arquivo", null, true)).toBeNull();
  });
});
