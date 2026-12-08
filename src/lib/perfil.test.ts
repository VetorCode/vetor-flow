import { describe, expect, it } from "vitest";
import {
  cpfValido,
  formatarCpf,
  formatarTelefone,
  soDigitos,
  telefoneValido,
} from "./perfil";

describe("perfil", () => {
  it("confere o CPF", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("123")).toBe(false);
    expect(cpfValido(null)).toBe(false);
  });
  it("formata o CPF enquanto digita", () => {
    expect(formatarCpf("5299")).toBe("529.9");
    expect(formatarCpf("52998224725")).toBe("529.982.247-25");
    expect(formatarCpf("529982247259999")).toBe("529.982.247-25");
  });
  it("formata e confere o WhatsApp", () => {
    expect(formatarTelefone("62999998888")).toBe("(62) 99999-8888");
    expect(formatarTelefone("6233334444")).toBe("(62) 3333-4444");
    expect(formatarTelefone("5562999998888")).toBe("+55 (62) 99999-8888");
    expect(formatarTelefone("6")).toBe("(6");
    expect(telefoneValido("(62) 99999-8888")).toBe(true);
    expect(telefoneValido("9999")).toBe(false);
    expect(soDigitos("(62) 9")).toBe("629");
  });
});
