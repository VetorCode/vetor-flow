/**
 * Marcas dentro do cliente: itens do contrato por marca (limite por marca), peça com marca,
 * marca obrigatória quando o cliente tem marcas, e acesso só da equipe do cliente.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let contrato: string;
let fPost: string;
let marcaA: string;
let marcaB: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  fPost = (
    await db.query(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).rows[0].id;
  contrato = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  marcaA = (
    await db.query(
      "insert into marcas (agencia_id, cliente_id, nome) values ($1, $2, 'Marca A') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  marcaB = (
    await db.query(
      "insert into marcas (agencia_id, cliente_id, nome) values ($1, $2, 'Marca B') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  // marca A: 2 posts por mês; marca B: 1 post por mês
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, marca_id, quantidade, regra_excedente) values ($1, $2, $3, $4, 2, 'bloquear'), ($1, $2, $3, $5, 1, 'bloquear')",
    [c.agA, contrato, fPost, marcaA, marcaB],
  );
});
afterAll(() => t.encerrar());

async function novoPedido() {
  return (
    await db.query(
      "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Pedido') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id as string;
}

describe("marcas", () => {
  it("a peça nasce com a marca e consome o limite da própria marca", async () => {
    const pedido = await novoPedido();
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        pedido,
        contrato,
        JSON.stringify([
          {
            formato_id: fPost,
            quantidade: 2,
            marca_id: marcaA,
            data_publicacao: "2026-12-10",
          },
        ]),
      ]);
      const pecas = await q<{ marca_id: string }>(
        "select marca_id from pecas where pedido_id = $1",
        [pedido],
      );
      expect(pecas.map((p) => p.marca_id)).toEqual([marcaA, marcaA]);
      const saldo = await q<{ marca_id: string; reservado: number }>(
        "select i.marca_id, s.reservado from saldo_contrato s join contrato_itens i on i.id = s.contrato_item_id where s.competencia = '2026-12' order by i.marca_id",
      );
      expect(saldo.find((s) => s.marca_id === marcaA)?.reservado).toBe(2);
      expect(saldo.find((s) => s.marca_id === marcaB)?.reservado ?? 0).toBe(0);
    });
  });

  it("estourar o limite de uma marca não usa o saldo da outra", async () => {
    const pedido = await novoPedido();
    const linha = (marca: string, qtd: number) =>
      JSON.stringify([
        {
          formato_id: fPost,
          quantidade: qtd,
          marca_id: marca,
          data_publicacao: "2026-12-11",
        },
      ]);
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        pedido,
        contrato,
        linha(marcaA, 2),
      ]);
      // a marca A não tem mais saldo (limite 2, bloqueia excedente)...
      const pedido2 = (
        await q<{ id: string }>(
          "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Outro') returning id",
          [c.agA, c.clientes.agroSul],
        )
      )[0].id;
      await q("savepoint estouro");
      await expect(
        q("select triar_pedido($1, $2, $3::jsonb)", [
          pedido2,
          contrato,
          linha(marcaA, 1),
        ]),
      ).rejects.toThrow(/Marca A/);
      await q("rollback to savepoint estouro");
      // ...mas a marca B ainda tem o seu post
      const r = await q<{ triar_pedido: number }>(
        "select triar_pedido($1, $2, $3::jsonb)",
        [pedido2, contrato, linha(marcaB, 1)],
      );
      expect(r[0].triar_pedido).toBe(1);
    });
  });

  it("cliente com marcas exige a marca em toda peça", async () => {
    const pedido = await novoPedido();
    await t.isolado(async () => {
      await como(c.pessoas.atendA, c.agA, async (q) => {
        await expect(
          q("select triar_pedido($1, $2, $3::jsonb)", [
            pedido,
            contrato,
            JSON.stringify([{ formato_id: fPost, quantidade: 1 }]),
          ]),
        ).rejects.toThrow(/Escolha a marca/);
      });
    });
  });

  it("a marca de outro cliente é recusada no item do contrato", async () => {
    const outra = (
      await db.query(
        "insert into marcas (agencia_id, cliente_id, nome) values ($1, $2, 'De outro') returning id",
        [c.agA, c.clientes.aurora],
      )
    ).rows[0].id;
    await t.isolado(async () => {
      await expect(
        db.query(
          "insert into contrato_itens (agencia_id, contrato_id, formato_id, marca_id, quantidade) values ($1, $2, $3, $4, 1)",
          [c.agA, contrato, fPost, outra],
        ),
      ).rejects.toThrow(/mesmo cliente/);
    });
  });

  it("só a gestão do cliente cria marcas; designer, outra agência e portal não", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const r = await q(
        "insert into marcas (agencia_id, cliente_id, nome) values ($1, $2, 'Nova') returning id",
        [c.agA, c.clientes.agroSul],
      );
      expect(r).toHaveLength(1);
    });
    await t.isolado(async () => {
      await como(c.pessoas.designerA, c.agA, async (q) => {
        await expect(
          q(
            "insert into marcas (agencia_id, cliente_id, nome) values ($1, $2, 'X')",
            [c.agA, c.clientes.agroSul],
          ),
        ).rejects.toThrow();
      });
    });
    const outraAgencia = await como(c.pessoas.donoB, c.agB, async (q) =>
      q("select id from marcas"),
    );
    expect(outraAgencia).toHaveLength(0);
  });
});
