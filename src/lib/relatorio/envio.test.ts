import { describe, expect, it } from "vitest";
import { emailDoRelatorio, hojeEmSaoPaulo } from "./envio-corpo";

describe("envio do relatório", () => {
  it("usa o dia de São Paulo, não o de Greenwich", () => {
    // 02:00 UTC de 1º/12 ainda é 30/11 em São Paulo
    expect(hojeEmSaoPaulo(new Date("2026-12-01T02:00:00Z"))).toBe("2026-11-30");
    expect(hojeEmSaoPaulo(new Date("2026-12-01T12:00:00Z"))).toBe("2026-12-01");
  });
  it("escapa o nome do cliente no e-mail", () => {
    const e = emailDoRelatorio("A <b>&Co", "2026-11", "https://x/r");
    expect(e.html).not.toContain("<b>");
    expect(e.titulo).toContain("novembro de 2026");
  });
});
