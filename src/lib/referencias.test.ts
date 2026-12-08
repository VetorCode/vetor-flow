import { describe, expect, it } from "vitest";
import { lerLinks, normalizarLink, tituloDoLink } from "./referencias";

describe("normalizarLink", () => {
  it("aceita http(s) e completa o protocolo", () => {
    expect(normalizarLink("https://drive.google.com/x")).toBe(
      "https://drive.google.com/x",
    );
    expect(normalizarLink("instagram.com/p/abc")).toBe(
      "https://instagram.com/p/abc",
    );
    expect(normalizarLink(" http://exemplo.com.br ")).toBe(
      "http://exemplo.com.br/",
    );
  });
  it("recusa o que não é link da web", () => {
    expect(normalizarLink("javascript:alert(1)")).toBeNull();
    expect(normalizarLink("ftp://servidor.com/a")).toBeNull();
    expect(normalizarLink("localhost")).toBeNull();
    expect(normalizarLink("dois espaços.com")).toBeNull();
    expect(normalizarLink("")).toBeNull();
  });
});

describe("lerLinks", () => {
  it("separa por linha, vírgula ou espaço, tira repetidos e aponta os inválidos", () => {
    const r = lerLinks(
      "https://a.com/x\nb.com, https://a.com/x ; lixo\n\n  c.com/y z.com",
    );
    expect(r.validos).toEqual([
      "https://a.com/x",
      "https://b.com/",
      "https://c.com/y",
      "https://z.com/",
    ]);
    expect(r.invalidos).toEqual(["lixo"]);
  });
});

describe("tituloDoLink", () => {
  it("usa o domínio sem www", () => {
    expect(tituloDoLink("https://www.pinterest.com/pin/1")).toBe(
      "pinterest.com",
    );
  });
});
