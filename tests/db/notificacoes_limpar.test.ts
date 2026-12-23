/** Limpar notificações: cada pessoa limpa só os próprios avisos (exclusão lógica). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  for (const pessoa of [c.pessoas.atendA, c.pessoas.clienteA])
    await db.query(
      "insert into notificacoes (agencia_id, pessoa_id, tipo, titulo) values ($1, $2, 'comentario', 'Aviso de teste')",
      [c.agA, pessoa.id],
    );
});
afterAll(() => t.encerrar());

describe("limpar notificações", () => {
  it("limpa os próprios avisos e não mexe nos de outra pessoa", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await q(
        "update notificacoes set excluido_em = now() where excluido_em is null",
      );
      const sobra = await q(
        "select 1 from notificacoes where excluido_em is null",
      );
      expect(sobra).toHaveLength(0);
    });
    const [{ n }] = (
      await db.query(
        "select count(*)::int as n from notificacoes where pessoa_id = $1 and excluido_em is null",
        [c.pessoas.clienteA.id],
      )
    ).rows;
    expect(n).toBe(1);
  });

  it("não deixa mudar outros campos do aviso", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      await expect(
        t.isolado(() => q("update notificacoes set titulo = 'x'")),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
