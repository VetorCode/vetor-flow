import { describe, expect, it } from "vitest";
import { diasUteis, resumoPrazo } from "./formatos";

describe("resumoPrazo", () => {
  it("soma os dias antes e depois da publicação", () => {
    expect(
      resumoPrazo([
        { dias: 1, pos_publicacao: false },
        { dias: 2, pos_publicacao: false },
        { dias: 2, pos_publicacao: false },
        { dias: 7, pos_publicacao: true },
      ]),
    ).toEqual({ antes: 5, depois: 7 });
    expect(resumoPrazo([])).toEqual({ antes: 0, depois: 0 });
  });

  it("escreve singular e plural", () => {
    expect(diasUteis(1)).toBe("1 dia útil");
    expect(diasUteis(0)).toBe("0 dias úteis");
    expect(diasUteis(5)).toBe("5 dias úteis");
  });
});
