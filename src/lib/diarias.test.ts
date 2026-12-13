import { describe, expect, it } from "vitest";
import {
  celulaCsv,
  mesValido,
  somarDespesas,
  totaisPorCategoria,
} from "./diarias";

describe("diárias", () => {
  it("soma sem erro de centavos", () => {
    expect(
      somarDespesas([{ valor: 0.1 }, { valor: 0.2 }, { valor: "180.50" }]),
    ).toBe(180.8);
  });
  it("totais por categoria incluem as vazias", () => {
    const t = totaisPorCategoria([
      { categoria: "hospedagem", valor: 100 },
      { categoria: "hospedagem", valor: "50.25" },
      { categoria: "combustivel", valor: 30 },
    ]);
    expect(t.hospedagem).toBe(150.25);
    expect(t.combustivel).toBe(30);
    expect(t.outros).toBe(0);
  });
  it("mês inválido volta ao mês de hoje", () => {
    expect(mesValido("2026-11", "2026-12-13")).toBe("2026-11");
    expect(mesValido("2026-13", "2026-12-13")).toBe("2026-12");
    expect(mesValido(undefined, "2026-12-13")).toBe("2026-12");
    expect(mesValido("abc", "2026-12-13")).toBe("2026-12");
  });
  it("célula de CSV escapa aspas e fórmulas", () => {
    expect(celulaCsv('Hotel "Sul"')).toBe('"Hotel ""Sul"""');
    expect(celulaCsv("=1+1")).toBe('"\'=1+1"');
    expect(celulaCsv(null)).toBe('""');
  });
});
