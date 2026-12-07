import { describe, expect, it } from "vitest";
import { mensagemErroAuth, validarNovaSenha } from "./senha";

describe("validarNovaSenha", () => {
  it("aceita senha com 8+ caracteres, letras e números, igual à confirmação", () => {
    expect(validarNovaSenha("vetor2027", "vetor2027")).toBeNull();
  });

  it("recusa senha curta, sem número, sem letra ou diferente da confirmação", () => {
    expect(validarNovaSenha("abc123", "abc123")).toMatch(/8 caracteres/);
    expect(validarNovaSenha("somenteletras", "somenteletras")).toMatch(/letras e números/);
    expect(validarNovaSenha("12345678", "12345678")).toMatch(/letras e números/);
    expect(validarNovaSenha("vetor2027", "vetor2028")).toMatch(/não são iguais/);
  });
});

describe("mensagemErroAuth", () => {
  it("traduz os códigos conhecidos e tem resposta padrão", () => {
    expect(mensagemErroAuth("signup_disabled")).toMatch(/cadastro está desligado/);
    expect(mensagemErroAuth("user_already_exists")).toMatch(/Já existe uma conta/);
    expect(mensagemErroAuth(undefined, 429)).toMatch(/Muitas tentativas/);
    expect(mensagemErroAuth("qualquer")).toBe("Não deu certo. Tente de novo.");
  });
});
