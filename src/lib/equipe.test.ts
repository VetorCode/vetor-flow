import { describe, expect, it } from "vitest";
import {
  linhaHierarquica,
  montarArvore,
  textoPresenca,
  type PessoaDaEquipe,
} from "./equipe";

const p = (id: string, nome: string, gestorId: string | null = null) =>
  ({
    membroId: id,
    pessoaId: `p-${id}`,
    nome,
    email: "",
    telefone: null,
    foto: null,
    cargo: "",
    cargosExtras: [],
    gestorId,
    online: false,
    vistoEm: null,
  }) satisfies PessoaDaEquipe;

describe("textoPresenca", () => {
  const agora = new Date("2026-12-17T18:00:00Z");
  it("online e off-line", () => {
    expect(textoPresenca(true, null, agora)).toBe("Online");
    expect(textoPresenca(false, null, agora)).toBe("Off-line");
  });
  it("visto há minutos, hoje e ontem", () => {
    expect(textoPresenca(false, "2026-12-17T17:48:00Z", agora)).toBe(
      "Visto há 12 min",
    );
    expect(textoPresenca(false, "2026-12-17T14:05:00Z", agora)).toBe(
      "Visto hoje às 11:05",
    );
    expect(textoPresenca(false, "2026-12-16T14:05:00Z", agora)).toBe(
      "Visto ontem às 11:05",
    );
    expect(textoPresenca(false, "2026-12-10T14:05:00Z", agora)).toBe(
      "Visto há 7 dias",
    );
  });
});

describe("organograma", () => {
  const todos = [
    p("a", "Ana"),
    p("b", "Bia", "a"),
    p("c", "Caio", "b"),
    p("d", "Duda", "a"),
    p("e", "Edu", "zzz"),
  ];
  it("monta a árvore e põe na raiz quem não tem gestor válido", () => {
    const arvore = montarArvore(todos);
    expect(arvore.map((n) => n.pessoa.nome)).toEqual(["Ana", "Edu"]);
    expect(arvore[0].subordinados.map((n) => n.pessoa.nome)).toEqual([
      "Bia",
      "Duda",
    ]);
    expect(arvore[0].subordinados[0].subordinados[0].pessoa.nome).toBe("Caio");
  });
  it("não trava com ciclo vindo de dado ruim", () => {
    const ciclo = [p("a", "Ana", "b"), p("b", "Bia", "a")];
    expect(() => montarArvore(ciclo)).not.toThrow();
    expect(() => linhaHierarquica(ciclo, "a")).not.toThrow();
  });
  it("linha hierárquica vai do topo até a pessoa", () => {
    expect(linhaHierarquica(todos, "c").map((x) => x.nome)).toEqual([
      "Ana",
      "Bia",
      "Caio",
    ]);
    expect(linhaHierarquica(todos, "a").map((x) => x.nome)).toEqual(["Ana"]);
  });
});
