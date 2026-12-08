import { describe, expect, it } from "vitest";
import { dataHoraBr, extensao, iniciais, tipoDeArquivo } from "./arquivos";

describe("tipoDeArquivo", () => {
  it("usa o tipo MIME e, se faltar, a extensão", () => {
    expect(tipoDeArquivo("image/png", "arte")).toBe("imagem");
    expect(tipoDeArquivo(null, "ARTE.JPG")).toBe("imagem");
    expect(tipoDeArquivo("video/mp4", "reels")).toBe("video");
    expect(tipoDeArquivo("", "corte.mov")).toBe("video");
    expect(tipoDeArquivo("application/pdf", "proposta")).toBe("pdf");
    expect(tipoDeArquivo(undefined, "manual.pdf")).toBe("pdf");
    expect(tipoDeArquivo("application/zip", "fontes.zip")).toBe("outro");
  });
});

describe("extensao", () => {
  it("devolve a extensão em minúsculas ou vazio", () => {
    expect(extensao("Arte Final.PSD")).toBe("psd");
    expect(extensao("semextensao")).toBe("");
    expect(extensao(".gitignore")).toBe("");
  });
});

describe("dataHoraBr", () => {
  it("mostra dia/mês e hora no horário de São Paulo", () => {
    expect(dataHoraBr("2026-12-08T20:16:00Z")).toBe("08/12 17:16");
  });
});

describe("iniciais", () => {
  it("usa a primeira e a última palavra do nome", () => {
    expect(iniciais("Marcelo Bias")).toBe("MB");
    expect(iniciais("Ana Paula de Souza")).toBe("AS");
    expect(iniciais("ana")).toBe("A");
    expect(iniciais("  ")).toBe("?");
  });
});
