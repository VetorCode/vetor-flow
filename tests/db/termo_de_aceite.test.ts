/**
 * Termo de aceite: cada pessoa registra e lê só os próprios aceites; o registro não se altera nem se apaga.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const recusa = async (fn: () => Promise<unknown>) => {
  await expect(fn()).rejects.toThrow();
};

describe("aceite do termo", () => {
  it("a pessoa registra o próprio aceite, mesmo sem agência ativa", async () => {
    const linhas = await como(c.pessoas.semVinculo, null, (q) =>
      q(
        "insert into aceites_termos (pessoa_id, versao) values ($1, '2026-12-13') returning criado_em",
        [c.pessoas.semVinculo.id],
      ),
    );
    expect(linhas).toHaveLength(1);
  });

  it("não registra aceite em nome de outra pessoa", async () => {
    await recusa(() =>
      como(c.pessoas.gestorA, c.agA, (q) =>
        q("insert into aceites_termos (pessoa_id, versao) values ($1, 'x')", [
          c.pessoas.donoA.id,
        ]),
      ),
    );
  });

  it("a mesma versão não vale duas vezes para a mesma pessoa", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, async (q) => {
        await q(
          "insert into aceites_termos (pessoa_id, versao) values ($1, 'v1')",
          [c.pessoas.donoA.id],
        );
        await q(
          "insert into aceites_termos (pessoa_id, versao) values ($1, 'v1')",
          [c.pessoas.donoA.id],
        );
      }),
    );
  });

  it("uma versão nova é um novo aceite", async () => {
    const n = await como(c.pessoas.donoA, c.agA, async (q) => {
      await q(
        "insert into aceites_termos (pessoa_id, versao) values ($1, 'v1')",
        [c.pessoas.donoA.id],
      );
      await q(
        "insert into aceites_termos (pessoa_id, versao) values ($1, 'v2')",
        [c.pessoas.donoA.id],
      );
      return (await q("select 1 from aceites_termos")).length;
    });
    expect(n).toBe(2);
  });
});

describe("quem vê o quê", () => {
  it("cada pessoa vê só os próprios aceites, nem o dono vê os dos outros", async () => {
    await db.query(
      "insert into aceites_termos (pessoa_id, versao) values ($1, 'v9'), ($2, 'v9')",
      [c.pessoas.designerA.id, c.pessoas.clienteA.id],
    );
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from aceites_termos"),
    ).toBe(1);
    expect(
      await contar(
        c.pessoas.donoA,
        c.agA,
        "select 1 from aceites_termos where versao = 'v9'",
      ),
    ).toBe(0);
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from aceites_termos where versao = 'v9'",
      ),
    ).toBe(0);
  });

  it("anônimo não vê nem grava", async () => {
    await recusa(() =>
      como(null, null, (q) => q("select 1 from aceites_termos")),
    );
    await recusa(() =>
      como(null, null, (q) =>
        q("insert into aceites_termos (pessoa_id, versao) values ($1, 'x')", [
          c.pessoas.donoA.id,
        ]),
      ),
    );
  });
});

describe("o registro é uma prova: não muda e não some", () => {
  it("ninguém altera um aceite", async () => {
    await db.query(
      "insert into aceites_termos (pessoa_id, versao) values ($1, 'v7')",
      [c.pessoas.freela.id],
    );
    await recusa(() =>
      como(c.pessoas.freela, c.agA, (q) =>
        q(
          "update aceites_termos set versao = 'outra' where versao = 'v7' returning id",
        ),
      ),
    );
  });

  it("ninguém apaga um aceite", async () => {
    await recusa(() =>
      como(c.pessoas.freela, c.agA, (q) =>
        q("delete from aceites_termos where versao = 'v7' returning id"),
      ),
    );
  });
});
