import { describe, expect, it } from "vitest";
import { caminhoSeguro, gerarSlug, iniciais, nomeDeArquivoSeguro, proximoDaVolta, tamanhoLegivel } from "./texto";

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

describe("proximoDaVolta", () => {
  it("tira o caminho interno do endereço de volta", () => {
    expect(proximoDaVolta("https://flow.vetordigital.com.br/auth/callback?proximo=%2Fconvite%2Fabc")).toBe("/convite/abc");
    expect(proximoDaVolta("https://flow.vetordigital.com.br/auth/callback?proximo=/conta/senha")).toBe("/conta/senha");
  });

  it("cai no padrão quando falta ou é externo", () => {
    expect(proximoDaVolta("https://flow.vetordigital.com.br")).toBe("/");
    expect(proximoDaVolta("https://x.com/auth/callback?proximo=https://golpe.com")).toBe("/");
    expect(proximoDaVolta("")).toBe("/");
    expect(proximoDaVolta(null, "/conta/senha")).toBe("/conta/senha");
  });
});

describe("nomeDeArquivoSeguro e tamanhoLegivel", () => {
  it("limpa o nome mantendo a extensão", () => {
    expect(nomeDeArquivoSeguro("Logo Café (final).PNG")).toBe("logo-cafe-final.png");
    expect(nomeDeArquivoSeguro("../../etc/passwd")).toBe("passwd");
    expect(nomeDeArquivoSeguro("C:\\fotos\\Fazenda 01.JPG")).toBe("fazenda-01.jpg");
    expect(nomeDeArquivoSeguro("manual")).toBe("manual");
    expect(nomeDeArquivoSeguro("###.pdf")).toBe("arquivo.pdf");
  });

  it("escreve o tamanho em português", () => {
    expect(tamanhoLegivel(512)).toBe("512 B");
    expect(tamanhoLegivel(1536)).toBe("1,5 KB");
    expect(tamanhoLegivel(5 * 1024 * 1024)).toBe("5 MB");
    expect(tamanhoLegivel(null)).toBe("");
  });
});
