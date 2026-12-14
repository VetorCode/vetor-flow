import { describe, expect, it } from "vitest";
import {
  agruparPorEtapa,
  diasParada,
  linkDaProposta,
  mesesDoPrazo,
  situacaoDaProposta,
  totaisDaProposta,
  totalDoItem,
  valorDoContrato,
  valorFinalDaProposta,
} from "./propostas";

const mensal = (
  valor: number,
  prazo: string | null = null,
  incluido = true,
) => ({
  quantidade: 1,
  valor_unitario: valor,
  periodicidade: "mensal" as const,
  prazo,
  incluido,
});
const unico = (valor: number, quantidade = 1) => ({
  quantidade,
  valor_unitario: valor,
  periodicidade: "avulso" as const,
});

describe("totais da proposta", () => {
  it("separa mensal de pagamento único, sem erro de centavos", () => {
    const t = totaisDaProposta([
      { ...mensal(150.1), quantidade: 12 },
      { ...mensal(0.1), quantidade: 3 },
      { quantidade: 2, valor_unitario: 1800, periodicidade: "vigencia" },
      unico(99.99),
    ]);
    expect(t.mensal).toBe(1801.5);
    expect(t.unico).toBe(3699.99);
  });

  it("serviço desmarcado não entra no total", () => {
    expect(totaisDaProposta([mensal(1000), mensal(500, null, false)])).toEqual({
      mensal: 1000,
      unico: 0,
    });
    expect(totaisDaProposta([])).toEqual({ mensal: 0, unico: 0 });
  });

  it("valor da linha em centavos", () => {
    expect(totalDoItem({ quantidade: 3, valor_unitario: "19.90" })).toBe(5970);
  });
});

describe("valor do contrato", () => {
  it("soma o único com a recorrência pelo prazo de cada serviço", () => {
    expect(
      valorDoContrato([
        mensal(1000, "12 meses"),
        mensal(500, "6 meses"),
        unico(2000),
      ]),
    ).toEqual({ total: 2000 + 12000 + 3000, meses: 12 });
  });

  it("usa o prazo padrão quando o serviço não tem prazo; sem nenhum, não presume", () => {
    expect(valorDoContrato([mensal(1000)], 3)).toEqual({
      total: 3000,
      meses: 3,
    });
    expect(valorDoContrato([mensal(1000)])).toBeNull();
    expect(valorDoContrato([])).toBeNull();
  });

  it("só pagamento único vira o total sem meses", () => {
    expect(valorDoContrato([unico(1500), unico(500)])).toEqual({
      total: 2000,
      meses: 0,
    });
  });

  it("lê meses do texto do prazo", () => {
    expect(mesesDoPrazo("mínimo de 3 meses")).toBe(3);
    expect(mesesDoPrazo("mensal")).toBe(0);
    expect(mesesDoPrazo(null)).toBe(0);
  });
});

describe("situação, etapas e link", () => {
  it("vencida só vale para o que está em aberto", () => {
    for (const s of [
      "rascunho",
      "aguardando",
      "enviada",
      "em_alteracao",
    ] as const)
      expect(situacaoDaProposta(s, "2026-01-01", "2026-02-01")).toBe("vencida");
    expect(situacaoDaProposta("aprovada", "2026-01-01", "2026-02-01")).toBe(
      "aprovada",
    );
    expect(situacaoDaProposta("recusada", "2026-01-01", "2026-02-01")).toBe(
      "recusada",
    );
    expect(situacaoDaProposta("enviada", "2026-02-01", "2026-02-01")).toBe(
      "enviada",
    );
    expect(situacaoDaProposta("enviada", null, "2026-02-01")).toBe("enviada");
  });

  it("agrupa por etapa na ordem de aparição e deixa os sem etapa no fim", () => {
    const g = agruparPorEtapa([
      { etapa: null, id: 1 },
      { etapa: "Etapa 2", id: 2 },
      { etapa: "Etapa 1", id: 3 },
      { etapa: "Etapa 2", id: 4 },
    ]);
    expect(g.map((x) => [x.etapa, x.itens.map((i) => i.id)])).toEqual([
      ["Etapa 2", [2, 4]],
      ["Etapa 1", [3]],
      ["", [1]],
    ]);
  });

  it("dias parada: só passa de 3 dias", () => {
    expect(diasParada("2026-02-01T10:00:00Z", "2026-02-04")).toBe(0);
    expect(diasParada("2026-02-01T10:00:00Z", "2026-02-10")).toBe(9);
  });

  it("link público", () => {
    expect(linkDaProposta("https://flow.exemplo.com.br/", "abc-12345678")).toBe(
      "https://flow.exemplo.com.br/p/abc-12345678",
    );
  });
});

describe("valorFinalDaProposta", () => {
  it("soma os pagamentos únicos mesmo quando há serviço mensal sem prazo", () => {
    expect(valorFinalDaProposta([unico(1500), mensal(1000)])).toEqual({
      total: 1500,
      meses: 0,
      semPrazo: 1,
    });
  });

  it("únicos mais mensais pelo prazo; opcional fica de fora", () => {
    expect(
      valorFinalDaProposta([
        unico(1500),
        mensal(1000, "12 meses"),
        mensal(500, "6 meses", false),
      ]),
    ).toEqual({ total: 13500, meses: 12, semPrazo: 0 });
  });

  it("só únicos; sem nada, null", () => {
    expect(valorFinalDaProposta([unico(1500), unico(500)])).toEqual({
      total: 2000,
      meses: 0,
      semPrazo: 0,
    });
    expect(valorFinalDaProposta([])).toBeNull();
  });
});
