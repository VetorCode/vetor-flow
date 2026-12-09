import { describe, expect, it } from "vitest";
import {
  destaques,
  escalaDoEixo,
  mesAnterior,
  porcento,
  rotuloDoMes,
  segmentosDoMes,
  situacaoDaFranquia,
  ultimosMeses,
  variacaoDoMes,
  type Relatorio,
} from "./index";

const base: Relatorio = {
  versao: 1,
  fixado: false,
  competencia: "2026-11",
  agencia: "Vetor",
  gerado_em: "2026-12-01T12:00:00Z",
  cliente: { id: "c", nome: "Agro Sul", rodadas_incluidas: 2 },
  totais: {
    total: 5,
    aprovadas: 3,
    publicadas: 2,
    em_producao: 1,
    aguardando_cliente: 1,
    em_ajuste: 0,
    canceladas: 1,
    aprovadas_sem_ajuste: 1,
    rodadas: 4,
    pecas_acima_das_rodadas: 1,
    excedentes: 0,
  },
  tempo_resposta_dias: 3,
  por_formato: [],
  por_marca: [],
  evolucao: [
    { competencia: "2026-10", total: 3, aprovadas: 3 },
    { competencia: "2026-11", total: 5, aprovadas: 3 },
  ],
};

describe("datas", () => {
  it("escreve o mês por extenso e volta um mês, inclusive na virada do ano", () => {
    expect(rotuloDoMes("2026-03")).toBe("março de 2026");
    expect(mesAnterior("2026-01")).toBe("2025-12");
    expect(mesAnterior("2026-11")).toBe("2026-10");
  });

  it("lista os últimos meses do mais novo ao mais antigo", () => {
    expect(ultimosMeses("2026-12-09", 3)).toEqual([
      "2026-12",
      "2026-11",
      "2026-10",
    ]);
    expect(ultimosMeses("2026-02-01", 3)).toEqual([
      "2026-02",
      "2026-01",
      "2025-12",
    ]);
  });
});

describe("contas do relatório", () => {
  it("percentuais e variação contra o mês anterior", () => {
    expect(porcento(1, 3)).toBe(33);
    expect(porcento(0, 0)).toBeNull();
    expect(variacaoDoMes(base)).toEqual({
      atual: 5,
      anterior: 3,
      diferenca: 2,
    });
  });

  it("os segmentos somem quando zerados e seguem a ordem fixa", () => {
    expect(
      segmentosDoMes(base.totais).map((s) => [s.chave, s.valor, s.cor]),
    ).toEqual([
      ["entregues", 3, 1],
      ["cliente", 1, 3],
      ["producao", 1, 4],
    ]);
  });

  it("franquia: ok, atenção a partir de 80% e excedeu", () => {
    expect(situacaoDaFranquia({ contratado: 12, usado: 5, excedente: 0 })).toBe(
      "ok",
    );
    expect(situacaoDaFranquia({ contratado: 10, usado: 8, excedente: 0 })).toBe(
      "atencao",
    );
    expect(
      situacaoDaFranquia({ contratado: 10, usado: 11, excedente: 1 }),
    ).toBe("excedeu");
  });

  it("eixo com passos inteiros e topo acima do maior valor", () => {
    expect(escalaDoEixo(0).marcas).toEqual([0, 1]);
    expect(escalaDoEixo(7)).toEqual({ topo: 8, marcas: [0, 2, 4, 6, 8] });
    expect(escalaDoEixo(43).topo).toBe(50);
  });
});

describe("destaques", () => {
  it("resume o mês em frases", () => {
    const f = destaques(base);
    expect(f[0]).toBe(
      "5 peças trabalhadas em novembro de 2026, 2 a mais que no mês anterior.",
    );
    expect(f).toContain(
      "33% das peças aprovadas passaram de primeira, sem pedido de ajuste.",
    );
    expect(f).toContain(
      "O tempo médio de resposta nas aprovações foi de 3,0 dias.",
    );
    expect(f).toContain("1 peça aguarda aprovação para seguir.");
  });

  it("avisa de franquia no limite e de atraso do projeto", () => {
    const f = destaques({
      ...base,
      franquia: [
        {
          formato: "Post",
          marca: null,
          contratado: 10,
          usado: 9,
          excedente: 0,
          percentual: 90,
        },
        {
          formato: "Reels",
          marca: "VIG",
          contratado: 4,
          usado: 5,
          excedente: 1,
          percentual: 125,
        },
      ],
      atrasos: { dias: 7, vezes: 1 },
    });
    expect(f).toContain("Post: 9 de 10 do contratado já foram usados.");
    expect(f).toContain("Reels (VIG): o contratado (4) foi ultrapassado.");
    expect(f.at(-1)).toMatch(/deslocado em 7 dias/);
  });

  it("mês sem peças diz isso sem inventar número", () => {
    const f = destaques({
      ...base,
      totais: { ...base.totais, total: 0, aprovadas: 0, aguardando_cliente: 0 },
      tempo_resposta_dias: null,
    });
    expect(f).toEqual(["Nenhuma peça foi trabalhada em novembro de 2026."]);
  });
});
