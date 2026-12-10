/**
 * Tour de primeiros passos: o dono de agência nova começa com o tour pendente;
 * cada pessoa lê e muda só a própria resposta.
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

describe("quem começa com o tour", () => {
  it("o dono de cada agência nova nasce com o tour pendente", async () => {
    const { rows } = await db.query<{ pessoa_id: string; estado: string }>(
      "select pessoa_id, estado from tours_guiados where agencia_id = any($1) order by estado",
      [[c.agA, c.agB]],
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.estado === "pendente")).toBe(true);
    expect(rows.map((r) => r.pessoa_id).sort()).toEqual(
      [c.pessoas.donoA.id, c.pessoas.donoB.id].sort(),
    );
  });

  it("gestor, atendimento, designer e cliente não ganham tour automático", async () => {
    const { rows } = await db.query(
      "select 1 from tours_guiados where agencia_id = $1 and pessoa_id <> $2",
      [c.agA, c.pessoas.donoA.id],
    );
    expect(rows).toHaveLength(0);
  });
});

describe("quem vê e quem muda", () => {
  it("o dono vê só a própria linha", async () => {
    expect(
      await contar(c.pessoas.donoA, c.agA, "select 1 from tours_guiados"),
    ).toBe(1);
  });

  it("os outros da agência não veem a linha do dono", async () => {
    for (const p of [
      c.pessoas.gestorA,
      c.pessoas.atendA,
      c.pessoas.designerA,
      c.pessoas.clienteA,
    ])
      expect(await contar(p, c.agA, "select 1 from tours_guiados")).toBe(0);
  });

  it("o dono de outra agência não vê o tour desta", async () => {
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from tours_guiados where agencia_id = $1",
        [c.agA],
      ),
    ).toBe(0);
  });

  it("o dono responde: visto, dispensado e de novo pendente", async () => {
    for (const estado of ["visto", "dispensado", "pendente"]) {
      const linhas = await como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "update tours_guiados set estado = $1 where pessoa_id = $2 returning estado",
          [estado, c.pessoas.donoA.id],
        ),
      );
      expect(linhas).toHaveLength(1);
    }
  });

  it("estado inválido é recusado", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update tours_guiados set estado = 'qualquer' returning id"),
      ),
    );
  });

  it("ninguém muda a resposta de outra pessoa", async () => {
    const linhas = await como(c.pessoas.gestorA, c.agA, (q) =>
      q(
        "update tours_guiados set estado = 'visto' where pessoa_id = $1 returning id",
        [c.pessoas.donoA.id],
      ),
    );
    expect(linhas).toHaveLength(0);
  });

  it("não dá para mudar a pessoa nem a agência da linha", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update tours_guiados set pessoa_id = $1 returning id", [
          c.pessoas.gestorA.id,
        ]),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update tours_guiados set agencia_id = $1 returning id", [c.agB]),
      ),
    );
  });
});

describe("abrir o tour por conta própria", () => {
  it("quem ainda não tem linha cria a própria (reabrir o tour)", async () => {
    const linhas = await como(c.pessoas.gestorA, c.agA, (q) =>
      q(
        `insert into tours_guiados (agencia_id, pessoa_id, estado)
         values ($1, $2, 'pendente') returning id`,
        [c.agA, c.pessoas.gestorA.id],
      ),
    );
    expect(linhas).toHaveLength(1);
  });

  it("não cria linha para outra pessoa", async () => {
    await recusa(() =>
      como(c.pessoas.atendA, c.agA, (q) =>
        q("insert into tours_guiados (agencia_id, pessoa_id) values ($1, $2)", [
          c.agA,
          c.pessoas.designerA.id,
        ]),
      ),
    );
  });

  it("não cria linha em agência que não é a ativa", async () => {
    await recusa(() =>
      como(c.pessoas.freela, c.agA, (q) =>
        q("insert into tours_guiados (agencia_id, pessoa_id) values ($1, $2)", [
          c.agB,
          c.pessoas.freela.id,
        ]),
      ),
    );
  });

  it("não há como apagar a linha", async () => {
    const linhas = await como(c.pessoas.donoA, c.agA, (q) =>
      q("delete from tours_guiados where pessoa_id = $1 returning id", [
        c.pessoas.donoA.id,
      ]).catch(() => []),
    ).catch(() => []);
    expect(linhas).toHaveLength(0);
  });
});
