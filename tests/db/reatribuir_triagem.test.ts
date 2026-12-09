/** Reatribuição manual da triagem: quem pode triar passa o pedido para outra pessoa que também pode e atende o cliente. */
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

async function novoPedido(cliente = c.clientes.agroSul, agencia = c.agA) {
  const { rows } = await db.query<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo, briefing) values ($1, $2, 'Post do campo', 'Briefing do pedido') returning id",
    [agencia, cliente],
  );
  return rows[0].id;
}
const responsavel = async (pedido: string) =>
  (
    await db.query<{ triagem_responsavel_id: string | null }>(
      "select triagem_responsavel_id from pedidos where id = $1",
      [pedido],
    )
  ).rows[0].triagem_responsavel_id;

describe("reatribuir a triagem", () => {
  it("o atendimento passa a triagem para outra pessoa que pode triar e atende o cliente; ela é avisada", async () => {
    await t.isolado(async () => {
      const pedido = await novoPedido();
      expect(await responsavel(pedido)).toBe(c.pessoas.atendA.id);
      const candidatos = await como(c.pessoas.atendA, c.agA, (q) =>
        q<{ pessoa_id: string; nome: string }>(
          "select * from candidatos_triagem($1)",
          [pedido],
        ),
      );
      const ids = candidatos.map((x) => x.pessoa_id);
      expect(ids).toContain(c.pessoas.atendA.id);
      expect(ids).not.toContain(c.pessoas.designerA.id); // designer não tria
      expect(ids).not.toContain(c.pessoas.clienteA.id); // cliente não tria
      const outro = ids.find((id) => id !== c.pessoas.atendA.id);
      expect(outro, "precisa haver outro candidato no cenário").toBeTruthy();

      // tudo na mesma transação (o `como` desfaz ao final); confere como superusuário depois da chamada
      await como(c.pessoas.atendA, c.agA, async (q) => {
        await q("select reatribuir_triagem($1, $2)", [pedido, outro]);
        await db.query("reset role");
        expect(await responsavel(pedido)).toBe(outro);
        const avisos = await db.query(
          "select 1 from notificacoes where pessoa_id = $1 and tipo = 'triagem' and pedido_id = $2 and titulo like 'Pedido passado%'",
          [outro, pedido],
        );
        expect(avisos.rowCount).toBe(1);

        // sem responsável: volta ao padrão do atendimento do cliente
        await db.query("set local role authenticated");
        await q("select reatribuir_triagem($1, null)", [pedido]);
        await db.query("reset role");
        expect(await responsavel(pedido)).toBe(c.pessoas.atendA.id);
      });
    });
  });

  it("recusa quem não pode triar, pessoa que não pode receber, pedido já triado e outra agência", async () => {
    await t.isolado(async () => {
      const pedido = await novoPedido();
      await como(c.pessoas.designerA, c.agA, async (q) => {
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.atendA.id,
            ]),
          ),
        ).rejects.toThrow(/Sem permissão/);
        await expect(
          t.isolado(() => q("select * from candidatos_triagem($1)", [pedido])),
        ).rejects.toThrow(/Sem permissão/);
      });
      await como(c.pessoas.atendA, c.agA, async (q) => {
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.designerA.id,
            ]),
          ),
        ).rejects.toThrow(/não pode triar/);
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.clienteA.id,
            ]),
          ),
        ).rejects.toThrow(/não pode triar/);
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.donoB.id,
            ]),
          ),
        ).rejects.toThrow(/não pode triar/);
      });
      await como(c.pessoas.donoB, c.agB, async (q) => {
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.donoB.id,
            ]),
          ),
        ).rejects.toThrow(/não encontrado/);
      });
      await db.query(
        "update pedidos set estado = 'em_producao' where id = $1",
        [pedido],
      );
      await como(c.pessoas.atendA, c.agA, async (q) => {
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.atendA.id,
            ]),
          ),
        ).rejects.toThrow(/já foi triado/);
      });
    });
  });

  it("o cliente não enxerga nem usa a reatribuição", async () => {
    await t.isolado(async () => {
      const pedido = await novoPedido();
      await como(c.pessoas.clienteA, c.agA, async (q) => {
        await expect(
          t.isolado(() =>
            q("select reatribuir_triagem($1, $2)", [
              pedido,
              c.pessoas.atendA.id,
            ]),
          ),
        ).rejects.toThrow(/Sem permissão/);
      });
    });
  });
});
