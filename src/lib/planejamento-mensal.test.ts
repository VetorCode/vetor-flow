import { describe, expect, it } from "vitest";
import {
  fimDoMes,
  ordenarPorSituacao,
  resumirMes,
} from "./planejamento-mensal";

const p = (...status: string[]) => status.map((s) => ({ status: s }));

describe("planejamento mensal", () => {
  it("sem plano e sem peças: falta planejar", () => {
    expect(resumirMes(false, []).situacao).toBe("falta");
  });
  it("plano sem peças ainda é rascunho", () => {
    expect(resumirMes(true, []).situacao).toBe("rascunho");
  });
  it("peça em produção ou ajuste mantém rascunho", () => {
    expect(resumirMes(true, p("aprovada", "em_producao")).situacao).toBe(
      "rascunho",
    );
    expect(resumirMes(false, p("em_ajuste")).situacao).toBe("rascunho");
  });
  it("tudo aprovado, mas nem tudo publicado", () => {
    const r = resumirMes(true, p("aprovada", "publicada"));
    expect(r.situacao).toBe("aprovado");
    expect(r).toMatchObject({
      total: 2,
      aprovadas: 1,
      publicadas: 1,
      rascunho: 0,
    });
  });
  it("tudo publicado ou concluído", () => {
    expect(resumirMes(true, p("publicada", "concluida")).situacao).toBe(
      "publicado",
    );
  });
  it("peça cancelada não conta", () => {
    expect(resumirMes(false, p("cancelada")).situacao).toBe("falta");
    expect(resumirMes(true, p("publicada", "cancelada")).situacao).toBe(
      "publicado",
    );
  });
  it("ordena do que mais precisa de atenção para o publicado, depois por nome", () => {
    const o = ordenarPorSituacao([
      { cliente: "Zeta", situacao: "publicado" as const },
      { cliente: "Beta", situacao: "falta" as const },
      { cliente: "Alfa", situacao: "falta" as const },
      { cliente: "Gama", situacao: "rascunho" as const },
    ]);
    expect(o.map((x) => x.cliente)).toEqual(["Alfa", "Beta", "Gama", "Zeta"]);
  });
  it("fim do mês, inclusive bissexto", () => {
    expect(fimDoMes("2026-12")).toBe("2026-12-31");
    expect(fimDoMes("2028-02")).toBe("2028-02-29");
  });
});
