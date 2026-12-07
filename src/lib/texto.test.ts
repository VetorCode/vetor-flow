import { describe, expect, it } from "vitest";
import { caminhoSeguro, gerarSlug, iniciais } from "./texto";

describe("iniciais", () => {
  it("usa primeira e última palavra", () => {
    expect(iniciais("Marina Costa")).toBe("MC");
    expect(iniciais("Jefferson Francis da Silva")).toBe("JS");
    expect(iniciais("ana")).toBe("A");
    expect(iniciais("  ")).toBe("?");
  });
});

describe("gerarSlug", () => {
  it("tira acentos, espaços e símbolos", () => {
    expect(gerarSlug("Vetor Digital")).toBe("vetor-digital");
    expect(gerarSlug("Officina de Criação & Filmes!")).toBe("officina-de-criacao-filmes");
    expect(gerarSlug("  --Agência--  ")).toBe("agencia");
  });

  it("produz algo aceito pela regra do banco", () => {
    expect(gerarSlug("São João Comunicação Ltda.")).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("caminhoSeguro", () => {
  it("aceita caminho interno e recusa endereço externo", () => {
    expect(caminhoSeguro("/configuracoes/membros")).toBe("/configuracoes/membros");
    expect(caminhoSeguro("https://golpe.com")).toBe("/");
    expect(caminhoSeguro("//golpe.com")).toBe("/");
    expect(caminhoSeguro("/\\golpe.com")).toBe("/");
    expect(caminhoSeguro(null)).toBe("/");
  });
});
