import { describe, expect, it } from "vitest";
import {
  faseDoCliente,
  hojeIso,
  situacaoDoPrazo,
  textoPrazoCliente,
} from "./pedidos";

describe("pedidos", () => {
  it("fase que o cliente vê", () => {
    expect(faseDoCliente("triagem", [])).toBe("recebido");
    expect(
      faseDoCliente("em_producao", ["em_producao", "revisao_interna"]),
    ).toBe("em_producao");
    expect(
      faseDoCliente("em_producao", ["em_producao", "aprovacao_cliente"]),
    ).toBe("para_aprovar");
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

describe("textoPrazoCliente", () => {
  const f = (iso: string) => iso.split("-").reverse().join("/");
  it("o prazo oficial vale; a sugestão fica aguardando", () => {
    expect(textoPrazoCliente({ prazo_prometido: "2099-12-20" }, f)).toBe(
      "prazo 20/12/2099",
    );
    expect(textoPrazoCliente({ prazo_sugerido: "2099-12-20" }, f)).toContain(
      "aguardando confirmação",
    );
    expect(textoPrazoCliente({}, f)).toBeNull();
  });
  it("prazo alterado mostra o motivo", () => {
    expect(
      textoPrazoCliente(
        {
          prazo_prometido: "2099-12-30",
          prazo_sugerido: "2099-12-20",
          prazo_situacao: "alterado",
          prazo_justificativa: "campanha de safra",
        },
        f,
      ),
    ).toBe("prazo 30/12/2099 (você sugeriu 20/12/2099: campanha de safra)");
  });
});

describe("datasDoPedido", () => {
  it("mostra solicitação, pedido do cliente e entrega ajustada", async () => {
    const { datasDoPedido } = await import("./pedidos");
    const r = datasDoPedido({
      criado_em: "2026-12-18T02:30:00Z",
      prazo_sugerido: "2026-12-20",
      prazo_prometido: "2026-12-23",
      prazo_situacao: "alterado",
    });
    expect(r[0].valor).toBe("17/12/2026");
    expect(r[1].valor).toBe("20/12/2026");
    expect(r[2].valor).toBe("23/12/2026 (ajustada pelo atendimento)");
  });
});
