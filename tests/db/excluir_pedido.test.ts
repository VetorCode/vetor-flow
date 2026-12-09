/** Excluir pedido: só dono e gestão, e só depois de cancelado. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

describe("excluir pedido", () => {
  it("a gestão exclui pedido cancelado e ele some da lista", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const [p] = await q<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Teste') returning id",
        [c.agA, c.clientes.agroSul],
      );
      await t.isolado(async () => {
        await expect(q("select excluir_pedido($1)", [p.id])).rejects.toThrow(
          /Cancele o pedido/,
        );
      });
      await q("select cancelar_pedido($1)", [p.id]);
      await q("select excluir_pedido($1)", [p.id]);
      const r = await q(
        "select id from pedidos where id = $1 and excluido_em is null",
        [p.id],
      );
      expect(r).toHaveLength(0);
    });
  });

  it("quem não gerencia a agência não exclui", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const [p] = await q<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Teste2') returning id",
        [c.agA, c.clientes.agroSul],
      );
      await q("select cancelar_pedido($1)", [p.id]);
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.atendA.id,
          email: c.pessoas.atendA.email,
          role: "authenticated",
          agencia_id: c.agA,
        }),
      ]);
      await t.isolado(async () => {
        await expect(q("select excluir_pedido($1)", [p.id])).rejects.toThrow(
          /Só o dono ou a gestão/,
        );
      });
    });
  });
});
