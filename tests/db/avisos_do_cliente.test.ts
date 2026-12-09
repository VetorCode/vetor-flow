/** Avisos internos do cliente: só a equipe do cliente vê, quem edita clientes cria e encerra. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "insert into cliente_avisos (agencia_id, cliente_id, titulo, ate) values ($1, $2, 'Posicionamento não validado', '2027-03-12')",
    [c.agA, c.clientes.agroSul],
  );
});
afterAll(() => t.encerrar());

describe("avisos do cliente", () => {
  it("a equipe do cliente vê o aviso", async () => {
    const r = await como(c.pessoas.designerA, c.agA, async (q) =>
      q("select titulo from cliente_avisos"),
    );
    expect(r).toHaveLength(1);
  });

  it("o contato do cliente (portal) e outra agência não veem", async () => {
    const portal = await como(c.pessoas.clienteA, c.agA, async (q) =>
      q("select id from cliente_avisos"),
    );
    expect(portal).toHaveLength(0);
    const outra = await como(c.pessoas.donoB, c.agB, async (q) =>
      q("select id from cliente_avisos"),
    );
    expect(outra).toHaveLength(0);
  });

  it("só quem edita clientes cria e encerra o aviso", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const novo = await q<{ id: string }>(
        "insert into cliente_avisos (agencia_id, cliente_id, titulo) values ($1, $2, 'Outro') returning id",
        [c.agA, c.clientes.agroSul],
      );
      expect(novo).toHaveLength(1);
      const feito = await q<{ id: string }>(
        "update cliente_avisos set encerrado_em = now() where id = $1 returning id",
        [novo[0].id],
      );
      expect(feito).toHaveLength(1);
    });
    await t.isolado(async () => {
      await como(c.pessoas.designerA, c.agA, async (q) => {
        await expect(
          q(
            "insert into cliente_avisos (agencia_id, cliente_id, titulo) values ($1, $2, 'X')",
            [c.agA, c.clientes.agroSul],
          ),
        ).rejects.toThrow();
      });
    });
  });
});
