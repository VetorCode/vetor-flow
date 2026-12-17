/**
 * Regras de acesso da ficha do cliente: marca, arquivos (tabela e Storage) e rastro.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const pasta = (agencia: string, cliente: string) =>
  `${agencia}/clientes/${cliente}`;

describe("localização do cliente", () => {
  it("atendimento grava o endereço e o contato só lê o endereço da própria empresa", async () => {
    const localizacao = "Ed. Comercial\nAv. Central, 30\nGoiânia - GO";
    const editar = (pessoa: typeof c.pessoas.atendA, agencia: string, valor: string) =>
      como(pessoa, agencia, (q) => q(
        "update clientes set localizacao = $1 where id = $2 returning localizacao",
        [valor, c.clientes.agroSul],
      ));

    expect(await t.persistente(c.pessoas.atendA, c.agA,
      "update clientes set localizacao = $1 where id = $2 returning localizacao",
      [localizacao, c.clientes.agroSul],
    )).toEqual([{ localizacao }]);
    expect(await editar(c.pessoas.designerA, c.agA, "Sem permissão")).toEqual([]);
    expect(await editar(c.pessoas.clienteA, c.agA, "Sem permissão")).toEqual([]);
    expect(await editar(c.pessoas.donoB, c.agB, "Outra agência")).toEqual([]);
    const enderecos = await como(c.pessoas.clienteA, c.agA, (q) =>
      q("select localizacao from clientes"),
    );
    expect(enderecos).toEqual([{ localizacao }]);
  });

  it("limita o endereço a 300 caracteres", async () => {
    await expect(como(c.pessoas.atendA, c.agA, (q) => q(
      "update clientes set localizacao = $1 where id = $2",
      ["a".repeat(301), c.clientes.agroSul],
    ))).rejects.toThrow(/clientes_localizacao_tamanho/);
  });
});

describe("marca do cliente", () => {
  it("todo cliente nasce com a ficha de marca", async () => {
    const { rows } = await db.query(
      "select 1 from cliente_marca where cliente_id = any($1)",
      [[c.clientes.agroSul, c.clientes.aurora, c.clientes.clienteB]],
    );
    expect(rows).toHaveLength(3);
    const novo = await como(c.pessoas.atendA, c.agA, async (q) => {
      const [cl] = await q<{ id: string }>(
        "insert into clientes (agencia_id, nome) values ($1, 'Café Serra Alta') returning id",
        [c.agA],
      );
      return q("select 1 from cliente_marca where cliente_id = $1", [cl.id]);
    });
    expect(novo).toHaveLength(1);
  });

  it("atendimento edita; designer só lê", async () => {
    const editar = (p: typeof c.pessoas.atendA) =>
      como(p, c.agA, (q) =>
        q(
          "update cliente_marca set tom_de_voz = 'Próximo e técnico', cores = '{#0E7C74,#111827}' where cliente_id = $1 returning id",
          [c.clientes.agroSul],
        ),
      );
    expect(await editar(c.pessoas.atendA)).toHaveLength(1);
    expect(await editar(c.pessoas.designerA)).toHaveLength(0);
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from cliente_marca"),
    ).toBe(2);
  });

  it("cores precisam estar no formato #RRGGBB", async () => {
    await expect(
      como(c.pessoas.atendA, c.agA, (q) =>
        q("update cliente_marca set cores = '{verde}' where cliente_id = $1", [
          c.clientes.agroSul,
        ]),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("contato do cliente vê a marca do próprio cliente e de nenhum outro", async () => {
    const r = await como(c.pessoas.clienteA, c.agA, (q) =>
      q<{ cliente_id: string }>("select cliente_id from cliente_marca"),
    );
    expect(r).toEqual([{ cliente_id: c.clientes.agroSul }]);
  });

  it("outra agência não vê nem altera", async () => {
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from cliente_marca where agencia_id = $1",
        [c.agA],
      ),
    ).toBe(0);
    expect(
      await contar(c.pessoas.donoA, c.agB, "select 1 from cliente_marca"),
    ).toBe(0);
  });
});

describe("arquivos do cliente (registro)", () => {
  const registrar = (
    p: typeof c.pessoas.atendA,
    cliente: string,
    caminho: string,
  ) =>
    como(p, c.agA, (q) =>
      q(
        "insert into arquivos_cliente (agencia_id, cliente_id, categoria, nome, caminho) values ($1, $2, 'logo', 'logo.png', $3) returning id",
        [c.agA, cliente, caminho],
      ),
    );

  it("atendimento registra na pasta certa; designer não registra", async () => {
    await expect(
      registrar(
        c.pessoas.atendA,
        c.clientes.agroSul,
        `${pasta(c.agA, c.clientes.agroSul)}/${randomUUID()}-logo.png`,
      ),
    ).resolves.toHaveLength(1);
    await expect(
      registrar(
        c.pessoas.designerA,
        c.clientes.agroSul,
        `${pasta(c.agA, c.clientes.agroSul)}/${randomUUID()}-logo.png`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("caminho fora da pasta do cliente é recusado", async () => {
    await expect(
      registrar(
        c.pessoas.atendA,
        c.clientes.agroSul,
        `${pasta(c.agA, c.clientes.aurora)}/${randomUUID()}-logo.png`,
      ),
    ).rejects.toThrow(/arquivo_na_pasta_do_cliente/);
    await expect(
      registrar(
        c.pessoas.atendA,
        c.clientes.agroSul,
        `${pasta(c.agB, c.clientes.agroSul)}/${randomUUID()}-logo.png`,
      ),
    ).rejects.toThrow(/arquivo_na_pasta_do_cliente/);
  });

  it("contato vê só os arquivos do próprio cliente", async () => {
    await db.query("savepoint arq");
    try {
      for (const cl of [c.clientes.agroSul, c.clientes.aurora]) {
        await db.query(
          "insert into arquivos_cliente (agencia_id, cliente_id, nome, caminho) values ($1, $2, 'x.pdf', $3)",
          [c.agA, cl, `${pasta(c.agA, cl)}/${randomUUID()}-x.pdf`],
        );
      }
      const r = await como(c.pessoas.clienteA, c.agA, (q) =>
        q<{ cliente_id: string }>(
          "select distinct cliente_id from arquivos_cliente",
        ),
      );
      expect(r).toEqual([{ cliente_id: c.clientes.agroSul }]);
    } finally {
      await db.query("rollback to savepoint arq");
    }
  });
});

describe("Storage (bucket arquivos)", () => {
  const enviar = (p: typeof c.pessoas.atendA, agencia: string, nome: string) =>
    como(p, agencia, (q) =>
      q(
        "insert into storage.objects (bucket_id, name) values ('arquivos', $1) returning id",
        [nome],
      ),
    );

  it("atendimento envia para a pasta do cliente; designer não (mas envia em outra pasta)", async () => {
    await expect(
      enviar(
        c.pessoas.atendA,
        c.agA,
        `${pasta(c.agA, c.clientes.agroSul)}/a.png`,
      ),
    ).resolves.toHaveLength(1);
    await expect(
      enviar(
        c.pessoas.designerA,
        c.agA,
        `${pasta(c.agA, c.clientes.agroSul)}/b.png`,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      enviar(
        c.pessoas.designerA,
        c.agA,
        `${c.agA}/pecas/${c.clientes.agroSul}/${randomUUID()}/v1.png`,
      ),
    ).resolves.toHaveLength(1);
  });

  it("ninguém envia para a pasta de outra agência nem com token alheio", async () => {
    await expect(
      enviar(
        c.pessoas.donoA,
        c.agA,
        `${pasta(c.agB, c.clientes.clienteB)}/x.png`,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      enviar(
        c.pessoas.donoA,
        c.agB,
        `${pasta(c.agB, c.clientes.clienteB)}/x.png`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("contato lê só a pasta do próprio cliente; outra agência não lê nada", async () => {
    await db.query("savepoint sto");
    try {
      await db.query(
        "insert into storage.objects (bucket_id, name) values ('arquivos', $1), ('arquivos', $2), ('arquivos', $3)",
        [
          `${pasta(c.agA, c.clientes.agroSul)}/logo.png`,
          `${pasta(c.agA, c.clientes.aurora)}/logo.png`,
          `${c.agA}/pecas/${c.clientes.agroSul}/${randomUUID()}/v1.png`,
        ],
      );
      const doCliente = await como(c.pessoas.clienteA, c.agA, (q) =>
        q<{ name: string }>("select name from storage.objects"),
      );
      expect(doCliente.map((o) => o.name)).toEqual([
        `${pasta(c.agA, c.clientes.agroSul)}/logo.png`,
      ]);
      expect(
        await contar(
          c.pessoas.donoB,
          c.agB,
          "select 1 from storage.objects where name like $1",
          [`${c.agA}/%`],
        ),
      ).toBe(0);
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from storage.objects",
        ),
      ).toBe(3);
    } finally {
      await db.query("rollback to savepoint sto");
    }
  });

  it("ninguém apaga arquivo pela API", async () => {
    // Sem política de DELETE nada é apagado. O Supabase local de verdade ainda recusa com erro
    // (trigger protect_delete); o Postgres simples do teste só devolve zero linhas. Os dois protegem.
    const apagados = await como(c.pessoas.donoA, c.agA, (q) =>
      q(
        "delete from storage.objects where bucket_id = 'arquivos' returning id",
      ).catch((e: Error) => {
        expect(e.message).toMatch(
          /Direct deletion from storage tables|row-level security|permission denied/i,
        );
        return [];
      }),
    );
    expect(apagados).toHaveLength(0);
  });
});

describe("rastro da ficha", () => {
  it("contato novo e mudança na marca ficam no histórico", async () => {
    const acoes = await como(c.pessoas.donoA, c.agA, async (q) => {
      await q(
        "insert into contatos (agencia_id, cliente_id, nome, email) values ($1, $2, 'Paula Agro', 'paula@agrosul.com')",
        [c.agA, c.clientes.agroSul],
      );
      await q(
        "update cliente_marca set missao = 'Sementes de alta performance' where cliente_id = $1",
        [c.clientes.agroSul],
      );
      return q<{ tabela: string; acao: string }>(
        "select tabela, acao from atividades where tabela in ('contatos', 'cliente_marca') order by criado_em",
      );
    });
    expect(acoes).toEqual([
      { tabela: "contatos", acao: "criar" },
      { tabela: "cliente_marca", acao: "alterar" },
    ]);
  });
});
