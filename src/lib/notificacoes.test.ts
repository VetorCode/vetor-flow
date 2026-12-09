import { describe, expect, it } from "vitest";
import { linkDaNotificacao } from "./notificacoes";

describe("linkDaNotificacao", () => {
  it("leva à etapa da peça, à peça ou ao pedido", () => {
    expect(
      linkDaNotificacao({ pedido_id: "p1", peca_id: "c1", tarefa_id: "t1" }),
    ).toBe("/pedidos/p1?peca=c1&etapa=t1");
    expect(
      linkDaNotificacao({ pedido_id: "p1", peca_id: "c1", tarefa_id: null }),
    ).toBe("/pedidos/p1?peca=c1");
    expect(
      linkDaNotificacao({ pedido_id: "p1", peca_id: null, tarefa_id: null }),
    ).toBe("/pedidos/p1");
    expect(
      linkDaNotificacao({ pedido_id: null, peca_id: null, tarefa_id: null }),
    ).toBe("/");
  });

  it("o lembrete de data comemorativa abre as datas do cliente", () => {
    expect(
      linkDaNotificacao({
        tipo: "data_comemorativa",
        cliente_id: "c9",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
      }),
    ).toBe("/clientes/c9/datas");
  });
});

describe("linkDaNotificacao: relatório", () => {
  it("abre o relatório do cliente", () => {
    expect(
      linkDaNotificacao({
        tipo: "relatorio",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
        cliente_id: "c9",
      }),
    ).toBe("/relatorios?cliente=c9");
  });
});
