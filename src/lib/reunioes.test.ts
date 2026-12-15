import { describe, expect, it } from "vitest";
import {
  diasDaVista,
  instanteBrasilia,
  somarDias,
  somarMeses,
} from "./reunioes";

describe("calendário de reuniões", () => {
  it("o mês mostra semanas inteiras (domingo a sábado) que cobrem todos os dias", () => {
    const d = diasDaVista("mes", "2026-12-15");
    expect(d.length % 7).toBe(0);
    expect(d[0]).toBe("2026-11-29"); // domingo
    expect(d).toContain("2026-12-31");
    expect(d[d.length - 1]).toBe("2027-01-02");
  });
  it("a semana tem 7 dias começando no domingo; o dia, um só", () => {
    expect(diasDaVista("semana", "2026-12-15")).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ]);
    expect(diasDaVista("dia", "2026-12-15")).toEqual(["2026-12-15"]);
  });
  it("soma dias e meses na virada do ano", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarMeses("2026-12-01", 1)).toBe("2027-01-01");
    expect(somarMeses("2026-01-01", -1)).toBe("2025-12-01");
  });
  it("converte dia e hora de Brasília para o instante certo", () => {
    expect(instanteBrasilia("2026-12-15", "14:30")).toBe(
      "2026-12-15T17:30:00.000Z",
    );
    expect(instanteBrasilia("2026-12-15", "")).toBeNull();
  });
});
