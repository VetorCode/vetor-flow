import { describe, expect, it } from "vitest";
import { faseDoCliente, hojeIso, situacaoDoPrazo } from "./pedidos";

describe("pedidos", () => {
  it("fase que o cliente vê", () => {
    expect(faseDoCliente("triagem", [])).toBe("recebido");
    expect(faseDoCliente("em_producao", ["em_producao", "revisao_interna"])).toBe("em_producao");
    expect(faseDoCliente("em_producao", ["em_producao", "aprovacao_cliente"])).toBe("para_aprovar");
    expect(faseDoCliente("concluido", ["concluida"])).toBe("concluido");
    expect(faseDoCliente("cancelado", [])).toBe("cancelado");
  });

  it("situação do prazo", () => {
    expect(situacaoDoPrazo("2026-12-07", "2026-12-08")).toBe("atrasada");
    expect(situacaoDoPrazo("2026-12-08", "2026-12-08")).toBe("hoje");
    expect(situacaoDoPrazo("2026-12-09", "2026-12-08")).toBe("proxima");
    expect(situacaoDoPrazo(null, "2026-12-08")).toBe("sem_prazo");
  });

  it("hoje usa o fuso de São Paulo", () => {
    expect(hojeIso(new Date("2026-12-09T01:30:00Z"))).toBe("2026-12-08");
    expect(hojeIso(new Date("2026-12-09T12:00:00Z"))).toBe("2026-12-09");
  });
});
