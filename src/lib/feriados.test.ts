import { describe, expect, it } from "vitest";
import {
  dataNoAno,
  datasNoPeriodo,
  diasEspeciaisDoAno,
  inicioDoLembrete,
  mapaDeDiasEspeciais,
  pascoa,
  proximaOcorrencia,
} from "./feriados";

describe("feriados nacionais", () => {
  it("acha a Páscoa e os dias que dependem dela", () => {
    expect(pascoa(2025).toISOString().slice(0, 10)).toBe("2025-04-20");
    expect(pascoa(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    const dias = new Map(diasEspeciaisDoAno(2026).map((d) => [d.data, d]));
    expect(dias.get("2026-04-03")).toMatchObject({
      nome: "Sexta-feira Santa",
      tipo: "feriado",
    });
    expect(dias.get("2026-02-16")).toMatchObject({
      nome: "Carnaval",
      tipo: "facultativo",
    });
    expect(dias.get("2026-02-17")).toMatchObject({
      nome: "Carnaval",
      tipo: "facultativo",
    });
    expect(dias.get("2026-02-18")).toMatchObject({
      nome: "Quarta-feira de Cinzas",
    });
    expect(dias.get("2026-06-04")).toMatchObject({
      nome: "Corpus Christi",
      tipo: "facultativo",
    });
  });

  it("traz os nove feriados fixos e fica em ordem de data", () => {
    const lista = diasEspeciaisDoAno(2026);
    const feriados = lista.filter((d) => d.tipo === "feriado");
    expect(feriados.map((d) => d.data)).toEqual([
      "2026-01-01",
      "2026-04-03",
      "2026-04-21",
      "2026-05-01",
      "2026-09-07",
      "2026-10-12",
      "2026-11-02",
      "2026-11-15",
      "2026-11-20",
      "2026-12-25",
    ]);
    expect([...lista].map((d) => d.data)).toEqual(
      [...lista].map((d) => d.data).sort(),
    );
  });

  it("junta dois anos para o calendário de dezembro e janeiro", () => {
    const m = mapaDeDiasEspeciais([2026, 2027, 2026]);
    expect(m.get("2026-12-25")?.nome).toBe("Natal");
    expect(m.get("2027-01-01")?.nome).toBe("Confraternização Universal");
  });
});

describe("datas comemorativas", () => {
  it("29/02 cai em 28/02 nos anos que não são bissextos", () => {
    expect(dataNoAno({ dia: 29, mes: 2 }, 2027)).toBe("2027-02-28");
    expect(dataNoAno({ dia: 29, mes: 2 }, 2028)).toBe("2028-02-29");
  });

  it("calcula a próxima ocorrência", () => {
    expect(
      proximaOcorrencia({ dia: 25, mes: 12, ano: null }, "2026-12-10"),
    ).toBe("2026-12-25");
    expect(
      proximaOcorrencia({ dia: 25, mes: 12, ano: null }, "2026-12-25"),
    ).toBe("2026-12-25");
    expect(
      proximaOcorrencia({ dia: 25, mes: 12, ano: null }, "2026-12-26"),
    ).toBe("2027-12-25");
    expect(
      proximaOcorrencia({ dia: 25, mes: 12, ano: 2026 }, "2026-12-26"),
    ).toBeNull();
    expect(
      proximaOcorrencia({ dia: 25, mes: 12, ano: 2027 }, "2026-12-26"),
    ).toBe("2027-12-25");
  });

  it("acha as datas de um período, repetindo todo ano ou só no ano marcado", () => {
    const itens = [
      {
        id: "a",
        titulo: "Natal",
        dia: 25,
        mes: 12,
        ano: null,
        antecedencia_dias: 21,
      },
      {
        id: "b",
        titulo: "Ano Novo",
        dia: 1,
        mes: 1,
        ano: null,
        antecedencia_dias: 21,
      },
      {
        id: "c",
        titulo: "Só 2027",
        dia: 2,
        mes: 1,
        ano: 2027,
        antecedencia_dias: 7,
      },
      {
        id: "d",
        titulo: "Só 2026",
        dia: 3,
        mes: 1,
        ano: 2026,
        antecedencia_dias: 7,
      },
    ];
    const r = datasNoPeriodo(itens, "2026-11-29", "2027-01-02");
    expect(r.map((x) => `${x.id}:${x.data}`).sort()).toEqual([
      "a:2026-12-25",
      "b:2027-01-01",
      "c:2027-01-02",
    ]);
  });

  it("o lembrete começa a antecedência de dias antes", () => {
    expect(inicioDoLembrete("2026-12-25", 21)).toBe("2026-12-04");
    expect(inicioDoLembrete("2027-01-10", 21)).toBe("2026-12-20");
  });
});
