import { describe, expect, it } from "vitest";
import { camposAlterados, descreverAtividade } from "./atividades";

describe("histórico em português", () => {
  it("descreve criação, alteração e remoção", () => {
    expect(descreverAtividade({ acao: "criar", tabela: "contatos", antes: null, depois: { nome: "Paula" } })).toBe(
      "criou o contato Paula",
    );
    expect(
      descreverAtividade({
        acao: "alterar",
        tabela: "clientes",
        antes: { nome: "Agro Sul", status: "ativo", atualizado_em: "1" },
        depois: { nome: "Agro Sul", status: "pausado", atualizado_em: "2" },
      }),
    ).toBe("alterou o cliente Agro Sul (situação)");
    expect(descreverAtividade({ acao: "excluir", tabela: "arquivos_cliente", antes: { nome: "logo.png" }, depois: { nome: "logo.png" } })).toBe(
      "removeu o arquivo logo.png",
    );
  });

  it("ignora carimbos de data e ids nos campos alterados", () => {
    expect(camposAlterados({ cores: [], atualizado_em: "1" }, { cores: ["#000000"], atualizado_em: "2" })).toEqual(["cores"]);
    expect(camposAlterados(null, { nome: "x" })).toEqual([]);
  });

  it("descreve contratos e autorizações", () => {
    expect(descreverAtividade({ acao: "criar", tabela: "contratos", antes: null, depois: { titulo: "Social 2027" } })).toBe(
      "criou o contrato Social 2027",
    );
    expect(
      descreverAtividade({ acao: "criar", tabela: "consumos", antes: null, depois: { tipo: "excedente_autorizado", quantidade: 2 } }),
    ).toBe("criou uma autorização de excedente (2)");
    expect(
      descreverAtividade({
        acao: "alterar",
        tabela: "contrato_itens",
        antes: { quantidade: 4, regra_excedente: "bloquear" },
        depois: { quantidade: 6, regra_excedente: "bloquear" },
      }),
    ).toBe("alterou um item da franquia (quantidade)");
  });
});
