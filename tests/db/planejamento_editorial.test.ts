/** Planejamento editorial: quem cria, quem vê e o tema na peça. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let peca: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  const formato = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).id;
  const contrato = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  const item = (
    await um<{ id: string }>(
      "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 50) returning id",
      [c.agA, contrato, formato],
    )
  ).id;
  const pedido = (
    await um<{ id: string }>(
      "insert into pedidos (agencia_id, cliente_id, titulo, estado) values ($1, $2, 'Campanha', 'em_producao') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  peca = (
    await um<{ id: string }>(
      `insert into pecas (agencia_id, pedido_id, cliente_id, formato_id, contrato_item_id, titulo, competencia, status)
       values ($1, $2, $3, $4, $5, 'Post', '2026-12', 'em_producao') returning id`,
      [c.agA, pedido, c.clientes.agroSul, formato, item],
    )
  ).id;
});
afterAll(() => t.encerrar());

const novoPlano = (q: typeof db.query | never, cliente: string) =>
  (q as unknown as (s: string, p: unknown[]) => Promise<{ id: string }[]>)(
    "insert into planejamentos_editoriais (agencia_id, cliente_id, nivel, inicio, fim, titulo) values ($1, $2, 'semestral', '2027-01-01', '2027-06-30', 'Semestre 1') returning id",
    [c.agA, cliente],
  );

describe("planejamento editorial", () => {
  it("o atendimento cria plano e temas e o tema vai para a peça", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [plano] = await novoPlano(q as never, c.clientes.agroSul);
      const [tema] = await q<{ id: string }>(
        "insert into temas_editoriais (agencia_id, cliente_id, planejamento_id, frente, nome) values ($1, $2, $3, 'Educativo', 'Safra 2027') returning id",
        [c.agA, c.clientes.agroSul, plano.id],
      );
      await q("select definir_tema_peca($1, $2)", [peca, tema.id]);
      const r = await q<{ tema_id: string }>(
        "select tema_id from pecas where id = $1",
        [peca],
      );
      expect(r[0].tema_id).toBe(tema.id);
      await q("select definir_tema_peca($1, null)", [peca]);
      const limpo = await q<{ tema_id: string | null }>(
        "select tema_id from pecas where id = $1",
        [peca],
      );
      expect(limpo[0].tema_id).toBeNull();
    });
  });

  it("o tema de outro cliente não vai para a peça", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [plano] = await q<{ id: string }>(
        "insert into planejamentos_editoriais (agencia_id, cliente_id, nivel, inicio, fim, titulo) values ($1, $2, 'mensal', '2027-01-01', '2027-01-31', 'Janeiro') returning id",
        [c.agA, c.clientes.aurora],
      );
      const [tema] = await q<{ id: string }>(
        "insert into temas_editoriais (agencia_id, cliente_id, planejamento_id, frente, nome) values ($1, $2, $3, 'Produto', 'Lançamento') returning id",
        [c.agA, c.clientes.aurora, plano.id],
      );
      await t.isolado(async () => {
        await expect(
          q("select definir_tema_peca($1, $2)", [peca, tema.id]),
        ).rejects.toThrow(/Tema não encontrado/);
      });
    });
  });

  it("o tema precisa ser do mesmo cliente do plano", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [plano] = await novoPlano(q as never, c.clientes.agroSul);
      await t.isolado(async () => {
        await expect(
          q(
            "insert into temas_editoriais (agencia_id, cliente_id, planejamento_id, frente, nome) values ($1, $2, $3, 'X', 'Y')",
            [c.agA, c.clientes.aurora, plano.id],
          ),
        ).rejects.toThrow();
      });
    });
  });

  it("quem não tria não cria nem troca tema", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await t.isolado(async () => {
        await expect(
          novoPlano(q as never, c.clientes.agroSul),
        ).rejects.toThrow();
      });
      await t.isolado(async () => {
        await expect(
          q("select definir_tema_peca($1, null)", [peca]),
        ).rejects.toThrow(/Sem permissão/);
      });
    });
  });

  it("o cliente do portal e outra agência não enxergam nada", async () => {
    await db.query(
      "insert into planejamentos_editoriais (agencia_id, cliente_id, nivel, inicio, fim, titulo) values ($1, $2, 'anual', '2027-01-01', '2027-12-31', 'Ano')",
      [c.agA, c.clientes.agroSul],
    );
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      expect(await q("select id from planejamentos_editoriais")).toHaveLength(
        0,
      );
    });
    await como(c.pessoas.donoB, c.agB, async (q) => {
      expect(await q("select id from planejamentos_editoriais")).toHaveLength(
        0,
      );
    });
  });

  it("valida o período", async () => {
    await t.isolado(async () => {
      await expect(
        db.query(
          "insert into planejamentos_editoriais (agencia_id, cliente_id, nivel, inicio, fim, titulo) values ($1, $2, 'mensal', '2027-02-10', '2027-02-01', 'Ruim')",
          [c.agA, c.clientes.agroSul],
        ),
      ).rejects.toThrow();
    });
  });
});
