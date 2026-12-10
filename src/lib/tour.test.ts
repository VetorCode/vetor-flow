import { describe, expect, it } from "vitest";
import { PASSOS, passoFeito, proximoPasso, type Contagens } from "./tour";

const vazio: Contagens = {
  identidade: 0,
  membros: 1,
  clientes: 0,
  contratos: 0,
  pedidos: 0,
};

describe("tour de primeiros passos", () => {
  it("agência nova: nada feito e o primeiro passo é a identidade", () => {
    expect(PASSOS.map((p) => passoFeito(p.chave, vazio))).toEqual([
      false,
      null,
      false,
      false,
      false,
      false,
    ]);
    expect(proximoPasso(vazio)).toBe("identidade");
  });

  it("o dono sozinho não conta como equipe; com mais uma pessoa, conta", () => {
    expect(passoFeito("equipe", { ...vazio, membros: 1 })).toBe(false);
    expect(passoFeito("equipe", { ...vazio, membros: 2 })).toBe(true);
  });

  it("o próximo passo pula os feitos e o que não é mensurável", () => {
    expect(proximoPasso({ ...vazio, identidade: 1 })).toBe("equipe");
    expect(proximoPasso({ ...vazio, identidade: 1, membros: 3 })).toBe(
      "cliente",
    );
  });

  it("tudo feito: não sobra próximo passo", () => {
    expect(
      proximoPasso({
        identidade: 1,
        membros: 2,
        clientes: 1,
        contratos: 1,
        pedidos: 1,
      }),
    ).toBeNull();
  });

  it("todo passo tem caminho no menu e aponta para uma rota do sistema", () => {
    for (const p of PASSOS) {
      expect(p.onde).toContain("›");
      expect(p.href.startsWith("/")).toBe(true);
    }
  });
});
