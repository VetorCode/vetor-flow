import { describe, expect, it } from "vitest";
import { traduzirErroBanco } from "./erros-banco";

describe("traduzirErroBanco", () => {
  it("permissão negada pelo RLS vira mensagem de permissão", () => {
    expect(traduzirErroBanco({ code: "42501", message: 'new row violates row-level security policy for table "x"' })).toBe(
      "Você não tem permissão para fazer isso.",
    );
  });

  it("repassa as exceções das nossas funções", () => {
    expect(traduzirErroBanco({ code: "42501", message: "Só o dono da agência pode definir ou alterar donos" })).toBe(
      "Só o dono da agência pode definir ou alterar donos",
    );
    expect(traduzirErroBanco({ code: "23514", message: "A tarefa precisa de um cargo da equipe" })).toBe(
      "A tarefa precisa de um cargo da equipe",
    );
  });

  it("nome repetido, item ligado e checagens genéricas", () => {
    expect(traduzirErroBanco({ code: "23505", message: "duplicate key" })).toMatch(/Já existe/);
    expect(traduzirErroBanco({ code: "23503", message: "fk" })).toMatch(/não foi encontrado/);
    expect(traduzirErroBanco({ code: "23514", message: 'violates check constraint "x"' })).toMatch(/fora do permitido/);
    expect(traduzirErroBanco(null)).toMatch(/Não deu certo/);
  });
});
