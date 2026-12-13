import { describe, expect, it } from "vitest";
import { textoUltimoAcesso } from "./ultimo-acesso";

const agora = new Date("2026-12-13T18:00:00Z"); // 15:00 em São Paulo

describe("textoUltimoAcesso", () => {
  it("nunca entrou", () => {
    expect(textoUltimoAcesso(null, agora)).toBe("Nunca entrou no sistema");
  });
  it("hoje, ontem e há N dias (no fuso de São Paulo)", () => {
    expect(textoUltimoAcesso("2026-12-13T13:05:00Z", agora)).toBe(
      "Último acesso: hoje às 10:05",
    );
    expect(textoUltimoAcesso("2026-12-12T12:00:00Z", agora)).toBe(
      "Último acesso: ontem às 09:00",
    );
    expect(textoUltimoAcesso("2026-12-08T12:00:00Z", agora)).toBe(
      "Último acesso: há 5 dias",
    );
  });
  it("depois de 30 dias mostra a data", () => {
    expect(textoUltimoAcesso("2026-10-01T12:00:00Z", agora)).toBe(
      "Último acesso: em 01/10/2026",
    );
  });
});
