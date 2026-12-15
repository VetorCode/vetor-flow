/**
 * Área Admin da Plataforma: só quem está em administradores_plataforma lista e muda agências.
 * Ser dono de uma agência não dá esse poder.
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
  await db.query(
    "insert into administradores_plataforma (pessoa_id) values ($1)",
    [c.pessoas.semVinculo.id],
  );
});
afterAll(() => t.encerrar());

const admin = () => c.pessoas.semVinculo;
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

describe("quem é administrador", () => {
  it("o administrador se reconhece; dono de agência não", async () => {
    expect(
      (
        await como(admin(), null, (q) =>
          q("select sou_admin_plataforma() as v"),
        )
      )[0].v,
    ).toBe(true);
    for (const p of [
      c.pessoas.donoA,
      c.pessoas.donoB,
      c.pessoas.gestorA,
      c.pessoas.clienteA,
    ])
      expect(
        (
          await como(p, c.agA, (q) => q("select sou_admin_plataforma() as v"))
        )[0].v,
      ).toBe(false);
  });

  it("ninguém lê nem grava a lista de administradores pela API", async () => {
    for (const p of [admin(), c.pessoas.donoA]) {
      await recusa(() =>
        como(p, c.agA, (q) => q("select * from administradores_plataforma")),
      );
      await recusa(() =>
        como(p, c.agA, (q) =>
          q("insert into administradores_plataforma (pessoa_id) values ($1)", [
            p.id,
          ]),
        ),
      );
    }
  });

  it("anônimo não chama as funções", async () => {
    await recusa(() =>
      como(null, null, (q) => q("select * from admin_listar_agencias()")),
    );
  });
});

describe("listar agências", () => {
  it("o administrador vê todas as agências, com contagens e o dono", async () => {
    const linhas = await como(admin(), null, (q) =>
      q<{
        id: string;
        membros_equipe: string;
        clientes: string;
        dono_email: string;
      }>(
        "select id, membros_equipe, clientes, dono_email from admin_listar_agencias() where id = any($1)",
        [[c.agA, c.agB]],
      ),
    );
    expect(linhas).toHaveLength(2);
    const a = linhas.find((l) => l.id === c.agA)!;
    expect(Number(a.membros_equipe)).toBeGreaterThanOrEqual(4);
    expect(Number(a.clientes)).toBeGreaterThanOrEqual(2);
    expect(a.dono_email).toBe(c.pessoas.donoA.email);
  });

  it("dono de agência, equipe e cliente são recusados", async () => {
    for (const p of [
      c.pessoas.donoA,
      c.pessoas.donoB,
      c.pessoas.gestorA,
      c.pessoas.clienteA,
    ])
      await recusa(() =>
        como(p, c.agA, (q) => q("select * from admin_listar_agencias()")),
      );
  });
});

describe("suspender e reativar", () => {
  it("suspender bloqueia a agência na hora; reativar devolve o acesso", async () => {
    expect(
      await contar(c.pessoas.donoB, c.agB, "select 1 from clientes"),
    ).toBeGreaterThan(0);
    await como(admin(), null, async (q) => {
      await db.query("reset role");
      await db.query("update agencias set plano = 'teste' where id = $1", [
        c.agB,
      ]);
      await db.query("set local role authenticated");
      await q("select admin_definir_status_agencia($1, 'suspensa')", [c.agB]);
      await db.query("reset role");
      const { rows } = await db.query(
        "select status from agencias where id = $1",
        [c.agB],
      );
      expect(rows[0].status).toBe("suspensa");
      await db.query("set local role authenticated");
    });
    await db.query("update agencias set plano = 'teste' where id = $1", [
      c.agB,
    ]);
    await db.query("update agencias set status = 'suspensa' where id = $1", [
      c.agB,
    ]);
    expect(await contar(c.pessoas.donoB, c.agB, "select 1 from clientes")).toBe(
      0,
    );
    // o membro ainda enxerga a própria agência (para a tela "conta suspensa")
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from agencias where id = $1",
        [c.agB],
      ),
    ).toBe(1);
    await db.query("update agencias set status = 'ativa' where id = $1", [
      c.agB,
    ]);
    expect(
      await contar(c.pessoas.donoB, c.agB, "select 1 from clientes"),
    ).toBeGreaterThan(0);
  });

  it("a agência interna não pode ser suspensa", async () => {
    await recusa(() =>
      como(admin(), null, (q) =>
        q("select admin_definir_status_agencia($1, 'suspensa')", [c.agA]),
      ),
    );
  });

  it("estado inválido e agência inexistente são recusados", async () => {
    await recusa(() =>
      como(admin(), null, (q) =>
        q("select admin_definir_status_agencia($1, 'encerrada')", [c.agB]),
      ),
    );
    await recusa(() =>
      como(admin(), null, (q) =>
        q(
          "select admin_definir_status_agencia('00000000-0000-0000-0000-000000000000', 'ativa')",
        ),
      ),
    );
  });

  it("dono da agência não suspende nem a própria nem outra", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select admin_definir_status_agencia($1, 'ativa')", [c.agA]),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select admin_definir_status_agencia($1, 'suspensa')", [c.agB]),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update agencias set status = 'suspensa' where id = $1", [c.agA]),
      ),
    );
  });
});

describe("plano", () => {
  it("o administrador muda o plano; outros não; valor inválido é recusado", async () => {
    await como(admin(), null, async (q) => {
      await q("select admin_definir_plano_agencia($1, 'profissional')", [
        c.agB,
      ]);
      await db.query("reset role");
      expect(
        (await db.query("select plano from agencias where id = $1", [c.agB]))
          .rows[0].plano,
      ).toBe("profissional");
      await db.query("set local role authenticated");
    });
    await recusa(() =>
      como(admin(), null, (q) =>
        q("select admin_definir_plano_agencia($1, 'gratis')", [c.agB]),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoB, c.agB, (q) =>
        q("select admin_definir_plano_agencia($1, 'profissional')", [c.agB]),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoB, c.agB, (q) =>
        q("update agencias set plano = 'profissional' where id = $1", [c.agB]),
      ),
    );
  });
});
