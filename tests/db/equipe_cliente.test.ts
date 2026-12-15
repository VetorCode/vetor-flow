/**
 * Equipe do cliente: quem não tem clientes.ver_todos só enxerga os clientes em que está
 * na equipe (e tudo que pende deles). O vínculo só entra por quem edita clientes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const desvincular = (p: Pessoa, cliente: string) =>
  db.query(
    "delete from cliente_equipe where pessoa_id = $1 and cliente_id = $2",
    [p.id, cliente],
  );

describe("quem enxerga quais clientes", () => {
  it("dono, gestor e somente leitura veem todos; atendimento e designer, só os da equipe", async () => {
    await t.isolado(async () => {
      await desvincular(c.pessoas.designerA, c.clientes.aurora);
      await desvincular(c.pessoas.atendA, c.clientes.agroSul);
      for (const p of [c.pessoas.donoA, c.pessoas.gestorA]) {
        expect(await contar(p, c.agA, "select 1 from clientes")).toBe(2);
      }
      expect(
        await contar(c.pessoas.designerA, c.agA, "select 1 from clientes"),
      ).toBe(1);
      expect(
        await contar(c.pessoas.atendA, c.agA, "select 1 from clientes"),
      ).toBe(1);
      const { rows } = await db.query<{ chave: string; ver: boolean }>(
        "select chave, 'clientes.ver_todos' = any (permissoes) as ver from cargos where agencia_id = $1",
        [c.agA],
      );
      const ver = Object.fromEntries(rows.map((r) => [r.chave, r.ver]));
      expect(ver).toMatchObject({
        dono: true,
        gestor: true,
        financeiro: true,
        somente_leitura: true,
        atendimento: false,
        designer: false,
        redator: false,
        editor: false,
      });
    });
  });

  it("quem não está na equipe não vê o cliente nem o que pende dele", async () => {
    const { freela } = c.pessoas;
    for (const tabela of [
      "clientes",
      "cliente_marca",
      "contatos",
      "acessos_cliente",
      "arquivos_cliente",
      "cliente_equipe",
    ]) {
      expect(await contar(freela, c.agA, `select 1 from ${tabela}`)).toBe(0);
    }
    // quem está na equipe vê
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from cliente_marca"),
    ).toBe(2);
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from cliente_equipe"),
    ).toBe(4);
  });

  it("contratos seguem a equipe, além da permissão contratos.ver", async () => {
    await t.isolado(async () => {
      await db.query(
        "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Contrato A', 'ativo', '2026-10-01'), ($1, $3, 'Contrato B', 'ativo', '2026-10-01')",
        [c.agA, c.clientes.agroSul, c.clientes.aurora],
      );
      expect(
        await contar(c.pessoas.gestorA, c.agA, "select 1 from contratos"),
      ).toBe(2);
      expect(
        await contar(c.pessoas.atendA, c.agA, "select 1 from contratos"),
      ).toBe(2);
      await desvincular(c.pessoas.atendA, c.clientes.aurora);
      expect(
        await contar(c.pessoas.atendA, c.agA, "select 1 from contratos"),
      ).toBe(1);
      // quem está na equipe, mas sem contratos.ver, não vê contrato
      expect(
        await contar(c.pessoas.designerA, c.agA, "select 1 from contratos"),
      ).toBe(0);
    });
  });

  it("o responsável do cliente também o enxerga, mesmo fora da equipe", async () => {
    await t.isolado(async () => {
      const { rows } = await db.query<{ id: string }>(
        "select id from membros where agencia_id = $1 and pessoa_id = $2",
        [c.agA, c.pessoas.freela.id],
      );
      await db.query("update clientes set responsavel_id = $1 where id = $2", [
        rows[0].id,
        c.clientes.aurora,
      ]);
      expect(
        await contar(c.pessoas.freela, c.agA, "select 1 from clientes"),
      ).toBe(1);
    });
  });

  it("a pasta de arquivos do cliente segue a equipe", async () => {
    await t.isolado(async () => {
      const pasta = (cliente: string) => `${c.agA}/clientes/${cliente}`;
      await db.query(
        `insert into storage.objects (bucket_id, name) values ('arquivos', $1 || '/logo.png'), ('arquivos', $2 || '/logo.png')`,
        [pasta(c.clientes.agroSul), pasta(c.clientes.aurora)],
      );
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from storage.objects",
        ),
      ).toBe(2);
      expect(
        await contar(c.pessoas.freela, c.agA, "select 1 from storage.objects"),
      ).toBe(0);
      await desvincular(c.pessoas.designerA, c.clientes.aurora);
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from storage.objects",
        ),
      ).toBe(1);
    });
  });
});

describe("montar a equipe do cliente", () => {
  const vincular = (q: Consulta, pessoa: Pessoa, cliente: string) =>
    q(
      "insert into cliente_equipe (agencia_id, cliente_id, pessoa_id) values ($1, $2, $3) returning id",
      [c.agA, cliente, pessoa.id],
    );

  it("atendimento põe e tira gente da equipe dos seus clientes", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [v] = await vincular(q, c.pessoas.freela, c.clientes.agroSul);
      expect(
        await q("select 1 from cliente_equipe where pessoa_id = $1", [
          c.pessoas.freela.id,
        ]),
      ).toHaveLength(1);
      // remover é lógico
      await q("update cliente_equipe set excluido_em = now() where id = $1", [
        v.id as string,
      ]);
      await expect(
        vincular(q, c.pessoas.freela, c.clientes.agroSul),
      ).resolves.toHaveLength(1); // pode voltar
    });
  });

  it("designer não monta equipe; atendimento não mexe em cliente que não enxerga", async () => {
    await expect(
      como(c.pessoas.designerA, c.agA, (q) =>
        vincular(q, c.pessoas.freela, c.clientes.agroSul),
      ),
    ).rejects.toThrow(/row-level security/);
    await t.isolado(async () => {
      await desvincular(c.pessoas.atendA, c.clientes.aurora);
      await expect(
        como(c.pessoas.atendA, c.agA, (q) =>
          vincular(q, c.pessoas.freela, c.clientes.aurora),
        ),
      ).rejects.toThrow(/row-level security/);
    });
  });

  it("só gente da equipe da agência entra; ninguém repete; outra agência não entra", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await expect(
        t.isolado(() => vincular(q, c.pessoas.clienteA, c.clientes.agroSul)),
      ).rejects.toThrow(/equipe da agência/);
      await expect(
        t.isolado(() => vincular(q, c.pessoas.donoB, c.clientes.agroSul)),
      ).rejects.toThrow(/equipe da agência/);
      await expect(
        t.isolado(() => vincular(q, c.pessoas.designerA, c.clientes.agroSul)),
      ).rejects.toThrow(/duplicate key|cliente_equipe_unico/);
      await expect(
        t.isolado(() => vincular(q, c.pessoas.freela, c.clientes.clienteB)),
      ).rejects.toThrow();
    });
  });

  it("não troca o cliente nem a pessoa de um vínculo existente", async () => {
    await expect(
      como(c.pessoas.atendA, c.agA, (q) =>
        q("update cliente_equipe set pessoa_id = $1", [c.pessoas.freela.id]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("quem cria um cliente sem ver todos entra na equipe; gestão não precisa", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const [novo] = await q<{ id: string }>(
        "insert into clientes (agencia_id, nome) values ($1, 'Carteira nova') returning id",
        [c.agA],
      );
      const equipe = await q<{ pessoa_id: string }>(
        "select pessoa_id from cliente_equipe where cliente_id = $1",
        [novo.id],
      );
      expect(equipe.map((e) => e.pessoa_id)).toEqual([c.pessoas.atendA.id]);
    });
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const [novo] = await q<{ id: string }>(
        "insert into clientes (agencia_id, nome) values ($1, 'Da gestão') returning id",
        [c.agA],
      );
      expect(
        await q("select 1 from cliente_equipe where cliente_id = $1", [
          novo.id,
        ]),
      ).toHaveLength(0);
    });
  });

  it("o vínculo fica no histórico", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      await vincular(q, c.pessoas.freela, c.clientes.agroSul);
      const r = await q(
        "select 1 from atividades where tabela = 'cliente_equipe' and acao = 'criar'",
      );
      expect(r.length).toBeGreaterThan(0);
    });
  });

  it("equipe de outra agência é invisível", async () => {
    expect(
      await contar(c.pessoas.donoB, c.agB, "select 1 from cliente_equipe"),
    ).toBe(0);
  });
});
