/** Menu lateral: só aparecem os serviços em contrato ativo dos clientes da equipe. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let servicoSocial: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const formato = (
    await db.query(
      "select id, servico_id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).rows[0] as { id: string; servico_id: string };
  servicoSocial = formato.servico_id;
  const contrato = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0] as { id: string };
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 50)",
    [c.agA, contrato.id, formato.id],
  );
});
afterAll(() => t.encerrar());

describe("serviços contratados", () => {
  it("a equipe vê o serviço do contrato ativo, mesmo sem ver contratos", async () => {
    const ids = await como(c.pessoas.designerA, c.agA, async (q) =>
      (
        await q<{ servicos_contratados: string }>(
          "select * from servicos_contratados()",
        )
      ).map((r) => r.servicos_contratados),
    );
    expect(ids).toEqual([servicoSocial]);
  });

  it("contrato encerrado não conta", async () => {
    await db.query(
      "update contratos set status = 'encerrado' where agencia_id = $1",
      [c.agA],
    );
    const ids = await como(
      c.pessoas.atendA,
      c.agA,
      async (q) => await q("select * from servicos_contratados()"),
    );
    expect(ids).toHaveLength(0);
    await db.query(
      "update contratos set status = 'ativo' where agencia_id = $1",
      [c.agA],
    );
  });

  it("outra agência e o cliente do portal não veem nada", async () => {
    const outra = await como(
      c.pessoas.donoB,
      c.agB,
      async (q) => await q("select * from servicos_contratados()"),
    );
    expect(outra).toHaveLength(0);
    const portal = await como(
      c.pessoas.clienteA,
      c.agA,
      async (q) => await q("select * from servicos_contratados()"),
    );
    expect(portal).toHaveLength(0);
  });
});
