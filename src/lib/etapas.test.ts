import { describe, expect, it } from "vitest";
import {
  areaDaEtapa,
  etapaAtualDe,
  etapaRevisadaPor,
  etapasDoCliente,
  PASSOS_DO_CLIENTE,
} from "./etapas";

describe("areaDaEtapa", () => {
  it("usa o cargo no trabalho e o tipo nas aprovações", () => {
    expect(areaDaEtapa("trabalho", "arquivo", "Designer")).toBe("Designer");
    expect(areaDaEtapa("trabalho", "arquivo", null)).toBe("Design");
    expect(areaDaEtapa("trabalho", "briefing", undefined)).toBe("Briefing");
    expect(areaDaEtapa("trabalho", "conteudo", null)).toBe("Conteúdo");
    expect(areaDaEtapa("trabalho", "nenhuma", null)).toBe("Etapa");
    expect(areaDaEtapa("aprovacao_interna", "nenhuma", "Gestor")).toBe(
      "Aprovação interna",
    );
    expect(areaDaEtapa("aprovacao_cliente", "nenhuma", null)).toBe("Cliente");
  });
});

describe("etapaAtualDe", () => {
  it("pega a em andamento; sem ela, a primeira que aguarda", () => {
    const e = [
      { ordem: 3, status: "pendente" },
      { ordem: 1, status: "concluida" },
      { ordem: 2, status: "em_andamento" },
    ];
    expect(etapaAtualDe(e)?.ordem).toBe(2);
    expect(
      etapaAtualDe([
        { ordem: 5, status: "pendente" },
        { ordem: 4, status: "pendente" },
      ])?.ordem,
    ).toBe(4);
    expect(etapaAtualDe([{ ordem: 1, status: "concluida" }])).toBeUndefined();
  });
});

describe("etapasDoCliente", () => {
  it("traduz o status da peça para o passo que o cliente enxerga", () => {
    expect(etapasDoCliente("em_producao").atual).toBe(1);
    expect(etapasDoCliente("em_ajuste").atual).toBe(1);
    expect(etapasDoCliente("revisao_interna").atual).toBe(2);
    expect(etapasDoCliente("aprovacao_cliente").atual).toBe(3);
    expect(PASSOS_DO_CLIENTE[etapasDoCliente("aprovacao_cliente").atual!]).toBe(
      "Aguardando você",
    );
    for (const s of ["aprovada", "publicada", "concluida"] as const)
      expect(etapasDoCliente(s).atual).toBe(4);
    expect(etapasDoCliente("cancelada")).toEqual({ atual: null, nota: null });
  });
});

describe("etapaRevisadaPor", () => {
  const etapas = [
    { ordem: 1, tipo: "trabalho", status: "concluida", entrega: "briefing" },
    { ordem: 2, tipo: "trabalho", status: "concluida", entrega: "conteudo" },
    {
      ordem: 3,
      tipo: "aprovacao_interna",
      status: "em_andamento",
      entrega: "nenhuma",
    },
    { ordem: 4, tipo: "trabalho", status: "pendente", entrega: "arquivo" },
    {
      ordem: 5,
      tipo: "aprovacao_interna",
      status: "pendente",
      entrega: "nenhuma",
    },
  ];
  it("a primeira aprovação revisa o conteúdo; a segunda, o arquivo", () => {
    expect(etapaRevisadaPor(etapas, etapas[2])?.entrega).toBe("conteudo");
    expect(etapaRevisadaPor(etapas, etapas[4])?.entrega).toBe("arquivo");
  });
  it("ignora etapas canceladas e devolve nada quando não há trabalho antes", () => {
    const comCancelada = etapas.map((e) =>
      e.ordem === 2 ? { ...e, status: "cancelada" } : e,
    );
    expect(etapaRevisadaPor(comCancelada, etapas[2])?.entrega).toBe("briefing");
    expect(etapaRevisadaPor(etapas, { ordem: 1 })).toBeUndefined();
  });
});
