/** Painel: configuração de limites e sinais de risco por cliente, sempre com as regras de acesso de quem pergunta. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

type Sinal = {
  cliente_id: string;
  cliente: string;
  codigo: string;
  gravidade: number;
  quantidade: number;
  detalhe: string;
};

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

  // pedido em produção com prazo vencido, peça com 5 ajustes e tarefas atrasadas/aguardando cliente
  const pedido = (
    await um<{ id: string }>(
      "insert into pedidos (agencia_id, cliente_id, titulo, estado, prazo_prometido) values ($1, $2, 'Campanha', 'em_producao', '2020-01-10') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  const peca = (
    await um<{ id: string }>(
      `insert into pecas (agencia_id, pedido_id, cliente_id, formato_id, contrato_item_id, titulo, competencia, status, rodadas_ajuste_usadas)
       values ($1, $2, $3, $4, $5, 'Post', '2026-12', 'em_ajuste', 5) returning id`,
      [c.agA, pedido, c.clientes.agroSul, formato, item],
    )
  ).id;
  await db.query(
    `insert into tarefas (agencia_id, peca_id, cliente_id, ordem, titulo, tipo, status, prazo, iniciada_em)
     values ($1, $2, $3, 1, 'Design', 'trabalho', 'em_andamento', '2020-01-05', now() - interval '30 days'),
            ($1, $2, $3, 2, 'Design 2', 'trabalho', 'pendente', '2020-01-06', null),
            ($1, $2, $3, 3, 'Aprovação do cliente', 'aprovacao_cliente', 'em_andamento', '2020-01-07', now() - interval '10 days')`,
    [c.agA, peca, c.clientes.agroSul],
  );
  // pedido parado na triagem do outro cliente
  await db.query(
    "insert into pedidos (agencia_id, cliente_id, titulo, criado_em) values ($1, $2, 'Parado', now() - interval '9 days')",
    [c.agA, c.clientes.aurora],
  );
});
afterAll(() => t.encerrar());

const sinais = (q: (s: string) => Promise<Sinal[]>) =>
  q("select * from sinais_dos_clientes()");

describe("sinais de risco", () => {
  it("o gestor vê refação, atraso, pedido atrasado, cliente sem resposta e triagem parada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const r = await sinais(q as never);
      const por = (cli: string, cod: string) =>
        r.find((x) => x.cliente_id === cli && x.codigo === cod);
      const sul = c.clientes.agroSul;
      expect(por(sul, "refacao")).toMatchObject({
        quantidade: 1,
        gravidade: 3,
      });
      expect(por(sul, "atraso")).toMatchObject({ quantidade: 2, gravidade: 3 });
      expect(por(sul, "pedido_atrasado")).toMatchObject({
        quantidade: 1,
        gravidade: 3,
      });
      expect(por(sul, "cliente_sem_resposta")).toMatchObject({ quantidade: 1 });
      expect(por(c.clientes.aurora, "triagem_parada")).toMatchObject({
        quantidade: 1,
        gravidade: 3,
      });
      // a aprovação do cliente não conta como atraso da equipe
      expect(por(sul, "atraso")?.detalhe).toMatch(/2 tarefas atrasadas/);
    });
  });

  it("o limite configurado muda o resultado", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await q(
        "insert into painel_configuracoes (agencia_id, limite_refacoes) values ($1, 6)",
        [c.agA],
      );
      const r = await sinais(q as never);
      expect(r.find((x) => x.codigo === "refacao")).toBeUndefined();
    });
  });

  it("o atendimento só vê os clientes que atende; o cliente do portal não vê nada", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const r = await sinais(q as never);
      const permitidos = await q<{ id: string }>("select id from clientes");
      const ids = new Set(permitidos.map((x) => x.id));
      expect(r.every((x) => ids.has(x.cliente_id))).toBe(true);
    });
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      expect(await sinais(q as never)).toEqual([]);
    });
  });

  it("outra agência não enxerga os sinais desta", async () => {
    await como(c.pessoas.donoB, c.agB, async (q) => {
      expect(await sinais(q as never)).toEqual([]);
    });
  });
});

describe("configuração do painel", () => {
  it("só quem edita configurações grava; a equipe lê", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await q(
        "insert into painel_configuracoes (agencia_id, blocos) values ($1, $2::jsonb)",
        [c.agA, JSON.stringify({ gestor: { diagnostico: false } })],
      );
      const r = await q<{ blocos: unknown }>(
        "select blocos from painel_configuracoes",
      );
      expect(r[0].blocos).toEqual({ gestor: { diagnostico: false } });
    });
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await t.isolado(async () => {
        await expect(
          q("insert into painel_configuracoes (agencia_id) values ($1)", [
            c.agA,
          ]),
        ).rejects.toThrow();
      });
    });
  });

  it("valida os limites", async () => {
    await t.isolado(async () => {
      await expect(
        db.query(
          "insert into painel_configuracoes (agencia_id, limite_refacoes) values ($1, 0)",
          [c.agA],
        ),
      ).rejects.toThrow(/limite_refacoes/);
    });
  });
});
