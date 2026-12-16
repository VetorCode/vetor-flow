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

  it("no portal, o aviso leva às telas do cliente", () => {
    const base = { pedido_id: null, peca_id: "p1", tarefa_id: null };
    expect(
      linkDaNotificacao({ ...base, tipo: "versao_enviada", portal: true }),
    ).toBe("/portal/pecas/p1");
    expect(linkDaNotificacao({ ...base, tipo: "diaria", portal: true })).toBe(
      "/portal/diarias",
    );
    expect(
      linkDaNotificacao({ ...base, tipo: "emergencia", portal: true }),
    ).toBe("/portal/emergencia");
    expect(linkDaNotificacao({ ...base, tipo: "prazo", portal: true })).toBe(
      "/portal/pedidos",
    );
  });

  it("planejamento: a equipe abre o plano do cliente e o cliente, o portal", () => {
    const base = {
      tipo: "planejamento",
      pedido_id: null,
      peca_id: null,
      tarefa_id: null,
      cliente_id: "c1",
    };
    expect(linkDaNotificacao(base)).toBe("/clientes/c1/planejamento");
    expect(linkDaNotificacao({ ...base, portal: true })).toBe(
      "/portal/planejamento",
    );
  });

  it("o cliente marcado abre a conversa da peça no portal", () => {
    expect(
      linkDaNotificacao({
        tipo: "mencao",
        pedido_id: "p1",
        peca_id: "pc1",
        tarefa_id: "t1",
        portal: true,
      }),
    ).toBe("/portal/conversas/pc1");
  });

  it("a menção abre o popup da tarefa onde a pessoa foi marcada", () => {
    expect(
      linkDaNotificacao({
        tipo: "mencao",
        pedido_id: "p1",
        peca_id: "pc1",
        tarefa_id: "t1",
      }),
    ).toBe(
      linkDaNotificacao({ pedido_id: "p1", peca_id: "pc1", tarefa_id: "t1" }),
    );
  });

  it("a passagem entre áreas abre a lista de passagens", () => {
    expect(
      linkDaNotificacao({
        tipo: "passagem",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
        cliente_id: "c9",
      }),
    ).toBe("/passagens");
  });

  it("o contrato a vencer abre os contratos do cliente", () => {
    expect(
      linkDaNotificacao({
        tipo: "contrato",
        cliente_id: "c9",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
      }),
    ).toBe("/clientes/c9/contratos");
  });

  it("a emergência abre a lista de emergências", () => {
    expect(
      linkDaNotificacao({
        tipo: "emergencia",
        cliente_id: "c9",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
      }),
    ).toBe("/emergencias");
  });

  it("a diária abre a agenda de diárias", () => {
    expect(
      linkDaNotificacao({
        tipo: "diaria",
        cliente_id: "c9",
        pedido_id: null,
        peca_id: null,
        tarefa_id: null,
      }),
    ).toBe("/diarias");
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
