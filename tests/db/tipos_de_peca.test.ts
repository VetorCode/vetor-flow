/** Tipos de peça: o cliente pede por tipo (o que o contrato cobre), o atendimento confirma na triagem. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import {
  criarCenario,
  fluxoComEtapaAtendimento,
  type Cenario,
} from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let contrato: string;
let fPost: string;
let fDesign: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await fluxoComEtapaAtendimento(db, c.agA);
  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  const formato = async (nome: string) =>
    (
      await um<{ id: string }>(
        "select id from formatos where agencia_id = $1 and nome = $2",
        [c.agA, nome],
      )
    ).id;
  fPost = await formato("Post de feed");
  fDesign = await formato("Peça de design");
  contrato = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social 2026', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  for (const f of [fPost, fDesign])
    await db.query(
      "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 4, 'pedir_autorizacao')",
      [c.agA, contrato, f],
    );
});
afterAll(() => t.encerrar());

describe("tipos de peça", () => {
  it("o catálogo traz o tipo padrão de cada formato", async () => {
    const r = await db.query(
      "select nome, tipo_peca from formatos where agencia_id = $1 and nome in ('Post de feed', 'Peça de design', 'Produção audiovisual')",
      [c.agA],
    );
    const por = Object.fromEntries(
      r.rows.map((l: { nome: string; tipo_peca: string }) => [
        l.nome,
        l.tipo_peca,
      ]),
    );
    expect(por).toMatchObject({
      "Post de feed": "social",
      "Peça de design": "design",
      "Produção audiovisual": "video",
    });
  });

  it("o cliente vê só os tipos que o contrato ativo cobre; outro cliente não vê os de terceiros", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      const [{ r }] = await q<{ r: string[] }>(
        "select tipos_do_contrato($1) as r",
        [c.clientes.agroSul],
      );
      expect(r).toEqual(["design", "social"]);
      const [{ r: alheio }] = await q<{ r: string[] }>(
        "select tipos_do_contrato($1) as r",
        [c.clientes.aurora],
      );
      expect(alheio).toEqual([]);
    });
  });

  it("o pedido guarda os tipos pedidos e o 'outro formato'; tipo inventado é recusado", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      const [{ id }] = await q<{ id: string }>(
        "select solicitar_pedido($1, 'Arte', 'Precisamos de uma arte para impressão.', null, null, '{}', $2, 'Adesivo para vitrine') as id",
        [c.clientes.agroSul, ["design_impresso", "social"]],
      );
      const [p] = await q<{ tipos_solicitados: string[]; tipo_outro: string }>(
        "select tipos_solicitados, tipo_outro from pedidos where id = $1",
        [id],
      );
      expect(p).toEqual({
        tipos_solicitados: ["design_impresso", "social"],
        tipo_outro: "Adesivo para vitrine",
      });
      await expect(
        t.isolado(() =>
          q(
            "select solicitar_pedido($1, 'Arte', 'Precisamos de uma arte para impressão.', null, null, '{}', $2, null)",
            [c.clientes.agroSul, ["hologram"]],
          ),
        ),
      ).rejects.toThrow(/Tipo de peça inválido/);
    });
  });

  it("a triagem grava o tipo confirmado de cada peça (padrão do formato, ou o que o atendimento escolher)", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [{ id }] = await q<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Misto') returning id",
        [c.agA, c.clientes.agroSul],
      );
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        id,
        contrato,
        JSON.stringify([
          { formato_id: fPost, quantidade: 1 },
          { formato_id: fDesign, quantidade: 1 },
          { formato_id: fDesign, quantidade: 1, tipo: "design_impresso" },
        ]),
      ]);
      const r = await q<{ tipo: string }>(
        "select tipo from pecas where pedido_id = $1 order by criado_em, titulo",
        [id],
      );
      expect(r.map((x) => x.tipo).sort()).toEqual([
        "design_digital",
        "design_impresso",
        "social",
      ]);
    });
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [{ id }] = await q<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Errado') returning id",
        [c.agA, c.clientes.agroSul],
      );
      await expect(
        t.isolado(() =>
          q("select triar_pedido($1, $2, $3::jsonb)", [
            id,
            contrato,
            JSON.stringify([{ formato_id: fPost, quantidade: 1, tipo: "x" }]),
          ]),
        ),
      ).rejects.toThrow(/Tipo de peça inválido/);
    });
  });

  it("a equipe informa os tipos ao criar o pedido, e só valores válidos", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [p] = await q<{ tipos_solicitados: string[] }>(
        "insert into pedidos (agencia_id, cliente_id, titulo, tipos_solicitados) values ($1, $2, 'Folder', array['design_impresso']) returning tipos_solicitados",
        [c.agA, c.clientes.agroSul],
      );
      expect(p.tipos_solicitados).toEqual(["design_impresso"]);
      await expect(
        t.isolado(() =>
          q(
            "insert into pedidos (agencia_id, cliente_id, titulo, tipos_solicitados) values ($1, $2, 'X', array['xyz'])",
            [c.agA, c.clientes.agroSul],
          ),
        ),
      ).rejects.toThrow();
    });
  });
});
