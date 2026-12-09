import { describe, expect, it } from "vitest";
import {
  MENSAGENS,
  climaDoCodigo,
  mensagemDoDia,
  momentoNoFuso,
  saudacaoDaHora,
} from "./saudacao";

describe("saudação", () => {
  it("muda pelo horário", () => {
    expect(saudacaoDaHora(2, "Ana")).toContain("madrugada");
    expect(saudacaoDaHora(9, "Ana")).toBe("Bom dia, Ana!");
    expect(saudacaoDaHora(15, "Ana")).toBe("Boa tarde, Ana!");
    expect(saudacaoDaHora(21, "Ana")).toBe("Boa noite, Ana!");
  });

  it("calcula a hora no fuso da pessoa e cai no de Brasília se o fuso for inválido", () => {
    const agora = new Date("2026-12-09T02:30:00Z");
    expect(momentoNoFuso("America/Sao_Paulo", agora)).toMatchObject({
      hora: 23,
      data: "2026-12-08",
    });
    expect(momentoNoFuso("Asia/Tokyo", agora)).toMatchObject({
      hora: 11,
      data: "2026-12-09",
    });
    expect(momentoNoFuso("fuso-que-nao-existe", agora).fuso).toBe(
      "America/Sao_Paulo",
    );
  });
});

describe("mensagem do dia", () => {
  it("é a mesma no dia e troca no dia seguinte", () => {
    expect(mensagemDoDia("2026-12-08")).toBe(mensagemDoDia("2026-12-08"));
    expect(mensagemDoDia("2026-12-08")).not.toBe(mensagemDoDia("2026-12-09"));
  });
  it("percorre todas as mensagens em sequência", () => {
    const vistas = new Set(
      Array.from({ length: MENSAGENS.length }, (_, i) =>
        mensagemDoDia(`2027-01-${String(i + 1).padStart(2, "0")}`),
      ),
    );
    expect(vistas.size).toBe(MENSAGENS.length);
  });
});

describe("clima", () => {
  it("traduz os códigos", () => {
    expect(climaDoCodigo(0, true).tipo).toBe("sol");
    expect(climaDoCodigo(0, false).tipo).toBe("noite");
    expect(climaDoCodigo(63, true).texto).toBe("Chuva");
    expect(climaDoCodigo(95, true).tipo).toBe("trovoada");
  });
});
