/**
 * Testes das regras de acesso (RLS) do Vetor Flow.
 *
 * Cada teste roda como um usuário de verdade: papel `authenticated` do Postgres
 * e claims do token em request.jwt.claims, exatamente como a API do Supabase faz.
 * Tudo acontece numa transação desfeita no fim; cada teste num savepoint próprio.
 */
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PERMISSOES } from "../../src/lib/permissoes";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";
import { URL_BANCO_TESTE } from "./setup";

const db = new Client({ connectionString: URL_BANCO_TESTE });
let c: Cenario;

type Consulta = <T extends Record<string, unknown> = Record<string, unknown>>(
  sql: string,
  params?: unknown[],
) => Promise<T[]>;

/**
 * Executa `fn` como a pessoa indicada, com `agencia` no claim agencia_id do token.
 * pessoa = null → visitante anônimo. Tudo é desfeito ao final.
 */
async function como<T>(
  pessoa: Pessoa | null,
  agencia: string | null,
  fn: (q: Consulta) => Promise<T>,
) {
  await db.query("savepoint teste");
  try {
    const claims = pessoa
      ? {
          sub: pessoa.id,
          email: pessoa.email,
          role: "authenticated",
          ...(agencia ? { agencia_id: agencia } : {}),
        }
      : { role: "anon" };
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);
    await db.query(`set local role ${pessoa ? "authenticated" : "anon"}`);
    const q: Consulta = async (sql, params) =>
      (await db.query(sql, params)).rows;
    return await fn(q);
  } finally {
    await db.query("rollback to savepoint teste");
  }
}

/** Atalho: quantas linhas uma consulta devolve para a pessoa. */
const contar = (
  pessoa: Pessoa | null,
  agencia: string | null,
  sql: string,
  params?: unknown[],
) => como(pessoa, agencia, async (q) => (await q(sql, params)).length);

beforeAll(async () => {
  await db.connect();
  await db.query("begin");
  c = await criarCenario(db);
});

afterAll(async () => {
  await db.query("rollback");
  await db.end();
});

describe("isolamento entre agências", () => {
  it("dono da A vê só a própria agência e seus clientes", async () => {
    const { donoA } = c.pessoas;
    expect(
      await como(donoA, c.agA, (q) => q("select id from agencias")),
    ).toEqual([{ id: c.agA }]);
    const clientes = await como(donoA, c.agA, (q) =>
      q<{ id: string }>("select id from clientes"),
    );
    expect(clientes.map((r) => r.id).sort()).toEqual(
      [c.clientes.agroSul, c.clientes.aurora].sort(),
    );
  });

  it("token com agência alheia (forjado ou antigo) não abre nada da B", async () => {
    const { donoA } = c.pessoas;
    expect(await contar(donoA, c.agB, "select 1 from clientes")).toBe(0);
    expect(
      await contar(
        donoA,
        c.agB,
        "select 1 from membros where agencia_id = $1",
        [c.agB],
      ),
    ).toBe(0);
    expect(
      await contar(donoA, c.agB, "select 1 from cargos where agencia_id = $1", [
        c.agB,
      ]),
    ).toBe(0);
    expect(
      await contar(donoA, c.agB, "select 1 from agencias where id = $1", [
        c.agB,
      ]),
    ).toBe(0);
  });

  it("não grava cliente na agência B estando na A", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("insert into clientes (agencia_id, nome) values ($1, 'Invasor')", [
          c.agB,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("não edita cliente da B (a linha nem aparece)", async () => {
    const alteradas = await como(c.pessoas.donoA, c.agA, (q) =>
      q("update clientes set nome = 'Hackeado' where id = $1 returning id", [
        c.clientes.clienteB,
      ]),
    );
    expect(alteradas).toHaveLength(0);
  });

  it("não liga membro a cargo de outra agência (FK composta)", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
          [c.cargosB.dono, c.pessoas.designerA.id, c.agA],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("freelancer em duas agências enxerga só a agência ativa do token", async () => {
    const { freela } = c.pessoas;
    // sem equipe de cliente, a freelancer não vê cliente nenhum, em nenhuma das duas
    expect(await contar(freela, c.agA, "select 1 from clientes")).toBe(0);
    expect(await contar(freela, c.agB, "select 1 from clientes")).toBe(0);
    // na equipe de um cliente em cada agência, vê só o da agência ativa
    await db.query("savepoint freela_equipe");
    await db.query(
      "insert into cliente_equipe (agencia_id, cliente_id, pessoa_id) values ($1, $2, $3), ($4, $5, $3)",
      [c.agA, c.clientes.agroSul, freela.id, c.agB, c.clientes.clienteB],
    );
    expect(
      await contar(
        freela,
        c.agA,
        "select 1 from clientes where agencia_id = $1",
        [c.agA],
      ),
    ).toBe(1);
    expect(
      await contar(
        freela,
        c.agA,
        "select 1 from clientes where agencia_id = $1",
        [c.agB],
      ),
    ).toBe(0);
    expect(
      await contar(
        freela,
        c.agB,
        "select 1 from clientes where agencia_id = $1",
        [c.agB],
      ),
    ).toBe(1);
    await db.query("rollback to freela_equipe");
    // mas lista as duas agências para poder trocar
    expect(await contar(freela, c.agA, "select 1 from agencias")).toBe(2);
  });

  it("conta sem vínculo e visitante anônimo não veem nada", async () => {
    expect(
      await contar(c.pessoas.semVinculo, null, "select 1 from agencias"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.semVinculo, c.agA, "select 1 from clientes"),
    ).toBe(0);
    await expect(contar(null, null, "select 1 from clientes")).rejects.toThrow(
      /permission denied/,
    );
    await expect(contar(null, null, "select 1 from agencias")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("vínculo desativado vale na hora", () => {
  it("membro desativado perde acesso mesmo com token ainda válido", async () => {
    await db.query("savepoint desativar");
    await db.query(
      "update membros set ativo = false where pessoa_id = $1 and agencia_id = $2",
      [c.pessoas.designerA.id, c.agA],
    );
    try {
      expect(
        await contar(c.pessoas.designerA, c.agA, "select 1 from clientes"),
      ).toBe(0);
      expect(
        await contar(c.pessoas.designerA, c.agA, "select 1 from agencias"),
      ).toBe(0);
    } finally {
      await db.query("rollback to savepoint desativar");
    }
  });

  it("agência suspensa bloqueia a equipe", async () => {
    await db.query("savepoint suspender");
    await db.query("update agencias set status = 'suspensa' where id = $1", [
      c.agA,
    ]);
    try {
      expect(
        await contar(c.pessoas.donoA, c.agA, "select 1 from clientes"),
      ).toBe(0);
    } finally {
      await db.query("rollback to savepoint suspender");
    }
  });
});

describe("cargos e permissões", () => {
  it("lista de chaves do banco é igual à do app", async () => {
    const { rows } = await db.query<{ chaves: string[] }>(
      "select app.chaves_permissao() as chaves",
    );
    expect(rows[0].chaves).toEqual([...PERMISSOES]);
  });

  it("atendimento cria cliente; designer não", async () => {
    const criar = (p: Pessoa) =>
      como(p, c.agA, (q) =>
        q(
          "insert into clientes (agencia_id, nome) values ($1, 'Café Serra Alta') returning id",
          [c.agA],
        ),
      );
    await expect(criar(c.pessoas.atendA)).resolves.toHaveLength(1);
    await expect(criar(c.pessoas.designerA)).rejects.toThrow(
      /row-level security/,
    );
  });

  it("designer vê clientes, mas não edita", async () => {
    const { designerA } = c.pessoas;
    expect(await contar(designerA, c.agA, "select 1 from clientes")).toBe(2);
    const alteradas = await como(designerA, c.agA, (q) =>
      q("update clientes set nome = 'X' where id = $1 returning id", [
        c.clientes.aurora,
      ]),
    );
    expect(alteradas).toHaveLength(0);
  });

  it("gestor não gerencia membros por padrão; dono sim", async () => {
    const mudar = (p: Pessoa) =>
      como(p, c.agA, (q) =>
        q(
          "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3 returning id",
          [c.cargosA.editor, c.pessoas.designerA.id, c.agA],
        ),
      );
    expect(await mudar(c.pessoas.gestorA)).toHaveLength(0);
    expect(await mudar(c.pessoas.donoA)).toHaveLength(1);
  });

  it("cargo não aceita chave de permissão inventada", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into cargos (agencia_id, nome, tipo, permissoes) values ($1, 'Hacker', 'equipe', '{tudo.liberado}')",
          [c.agA],
        ),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("cargo de cliente não pode ter permissões de equipe", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into cargos (agencia_id, nome, tipo, permissoes) values ($1, 'Cliente VIP', 'cliente', '{contratos.ver}')",
          [c.agA],
        ),
      ),
    ).rejects.toThrow(/cargo_cliente_sem_permissoes/);
  });

  it("ninguém altera as permissões do cargo Dono", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update cargos set permissoes = '{}' where id = $1", [
          c.cargosA.dono,
        ]),
      ),
    ).rejects.toThrow(/Dono da agência não pode ser alterado/);
  });
});

describe("proteção de donos e do próprio vínculo", () => {
  async function darGerenciaAoGestor() {
    // cargo novo com membros.gerenciar, dado ao gestor pelo dono (fora do RLS, para preparar)
    const { rows } = await db.query<{ id: string }>(
      "insert into cargos (agencia_id, nome, tipo, permissoes) values ($1, 'Gestor RH', 'equipe', '{membros.gerenciar}') returning id",
      [c.agA],
    );
    await db.query(
      "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
      [rows[0].id, c.pessoas.gestorA.id, c.agA],
    );
  }

  it("quem gerencia membros não promove ninguém a dono", async () => {
    await db.query("savepoint rh");
    try {
      await darGerenciaAoGestor();
      await expect(
        como(c.pessoas.gestorA, c.agA, (q) =>
          q(
            "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
            [c.cargosA.dono, c.pessoas.designerA.id, c.agA],
          ),
        ),
      ).rejects.toThrow(/Só o dono/);
    } finally {
      await db.query("rollback to savepoint rh");
    }
  });

  it("ninguém altera o próprio vínculo (nem para se promover)", async () => {
    await db.query("savepoint rh2");
    try {
      await darGerenciaAoGestor();
      await expect(
        como(c.pessoas.gestorA, c.agA, (q) =>
          q(
            "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
            [c.cargosA.gestor, c.pessoas.gestorA.id, c.agA],
          ),
        ),
      ).rejects.toThrow(/próprio vínculo/);
    } finally {
      await db.query("rollback to savepoint rh2");
    }
  });

  it("a agência nunca fica sem dono ativo", async () => {
    await db.query("savepoint sem_dono");
    try {
      await expect(
        db.query(
          "update membros set ativo = false where pessoa_id = $1 and agencia_id = $2",
          [c.pessoas.donoA.id, c.agA],
        ),
      ).rejects.toThrow(/pelo menos um dono/);
    } finally {
      await db.query("rollback to savepoint sem_dono");
    }
  });
});

describe("usuário de cliente", () => {
  it("vê só o cliente ligado a ele", async () => {
    const clientes = await como(c.pessoas.clienteA, c.agA, (q) =>
      q<{ id: string }>("select id from clientes"),
    );
    expect(clientes).toEqual([{ id: c.clientes.agroSul }]);
  });

  it("não vê cargos, contatos, unidades nem outros membros", async () => {
    const { clienteA } = c.pessoas;
    expect(await contar(clienteA, c.agA, "select 1 from contatos")).toBe(0);
    expect(await contar(clienteA, c.agA, "select 1 from unidades")).toBe(0);
    const membros = await como(clienteA, c.agA, (q) =>
      q<{ pessoa_id: string }>("select pessoa_id from membros"),
    );
    expect(membros).toEqual([{ pessoa_id: clienteA.id }]);
    const cargos = await como(clienteA, c.agA, (q) =>
      q<{ id: string }>("select id from cargos"),
    );
    expect(cargos).toEqual([{ id: c.cargosA.cliente }]);
  });

  it("não vê outras pessoas da agência", async () => {
    const pessoas = await como(c.pessoas.clienteA, c.agA, (q) =>
      q<{ id: string }>("select id from pessoas"),
    );
    expect(pessoas).toEqual([{ id: c.pessoas.clienteA.id }]);
  });

  it("vê os próprios acessos e nada mais", async () => {
    const acessos = await como(c.pessoas.clienteA, c.agA, (q) =>
      q<{ cliente_id: string; pode_aprovar: boolean }>(
        "select cliente_id, pode_aprovar from acessos_cliente",
      ),
    );
    expect(acessos).toEqual([
      { cliente_id: c.clientes.agroSul, pode_aprovar: true },
    ]);
  });

  it("não cria cliente nem se dá acesso a outro cliente", async () => {
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) =>
        q("insert into clientes (agencia_id, nome) values ($1, 'Meu') ", [
          c.agA,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) =>
        q(
          "insert into acessos_cliente (agencia_id, pessoa_id, cliente_id) values ($1, $2, $3)",
          [c.agA, c.pessoas.clienteA.id, c.clientes.aurora],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("acesso de cliente só vale para cargo de cliente", async () => {
    await expect(
      como(c.pessoas.atendA, c.agA, (q) =>
        q(
          "insert into acessos_cliente (agencia_id, pessoa_id, cliente_id) values ($1, $2, $3)",
          [c.agA, c.pessoas.designerA.id, c.clientes.aurora],
        ),
      ),
    ).rejects.toThrow(/cargo de cliente/);
  });
});

describe("dados pessoais e colunas sensíveis", () => {
  it("custo_hora não é legível pela API", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) => q("select custo_hora from membros")),
    ).rejects.toThrow(/permission denied/);
  });

  it("cada um edita o próprio nome, mas não o e-mail nem a agência ativa", async () => {
    const { designerA } = c.pessoas;
    await expect(
      como(designerA, c.agA, (q) =>
        q(
          "update pessoas set nome = 'Marina Costa' where id = $1 returning id",
          [designerA.id],
        ),
      ),
    ).resolves.toHaveLength(1);
    await expect(
      como(designerA, c.agA, (q) =>
        q("update pessoas set email = 'outro@x.com' where id = $1", [
          designerA.id,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como(designerA, c.agA, (q) =>
        q("update pessoas set agencia_ativa_id = $1 where id = $2", [
          c.agB,
          designerA.id,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("não edita o nome de outra pessoa", async () => {
    const alteradas = await como(c.pessoas.donoA, c.agA, (q) =>
      q("update pessoas set nome = 'X' where id = $1 returning id", [
        c.pessoas.designerA.id,
      ]),
    );
    expect(alteradas).toHaveLength(0);
  });
});

describe("exclusão", () => {
  it("ninguém apaga linha de verdade pela API (exclusão é lógica)", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("delete from clientes where id = $1", [c.clientes.aurora]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("delete from membros where pessoa_id = $1", [c.pessoas.designerA.id]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("registro de atividade", () => {
  it("mudança de cargo deixa rastro com antes e depois", async () => {
    const linhas = await como(c.pessoas.donoA, c.agA, async (q) => {
      await q(
        "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
        [c.cargosA.editor, c.pessoas.designerA.id, c.agA],
      );
      return q<{
        ator_id: string;
        acao: string;
        antes: { cargo_id: string };
        depois: { cargo_id: string };
      }>(
        "select ator_id, acao, antes, depois from atividades where tabela = 'membros' and acao = 'alterar' order by criado_em desc limit 1",
      );
    });
    expect(linhas[0].ator_id).toBe(c.pessoas.donoA.id);
    expect(linhas[0].antes.cargo_id).toBe(c.cargosA.designer);
    expect(linhas[0].depois.cargo_id).toBe(c.cargosA.editor);
  });

  it("só gestão vê o registro, e só da própria agência", async () => {
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from atividades"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from atividades"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.gestorA, c.agA, "select 1 from atividades"),
    ).toBeGreaterThan(0);
    expect(
      await contar(
        c.pessoas.donoA,
        c.agA,
        "select 1 from atividades where agencia_id = $1",
        [c.agB],
      ),
    ).toBe(0);
  });

  it("é imutável, até para o dono do banco", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) => q("delete from atividades")),
    ).rejects.toThrow(/permission denied/);
    await db.query("savepoint imutavel");
    try {
      await expect(
        db.query("update atividades set acao = 'criar'"),
      ).rejects.toThrow(/imutável/);
    } finally {
      await db.query("rollback to savepoint imutavel");
    }
    await db.query("savepoint imutavel2");
    try {
      await expect(db.query("delete from atividades")).rejects.toThrow(
        /imutável/,
      );
    } finally {
      await db.query("rollback to savepoint imutavel2");
    }
  });
});

describe("funções de login", () => {
  it("criar_agencia torna quem criou o dono e ativa a agência", async () => {
    const { semVinculo } = c.pessoas;
    const r = await como(semVinculo, null, async (q) => {
      const [{ id }] = await q<{ id: string }>(
        "select criar_agencia('Agência Nova', $1) as id",
        [`nova-${Date.now()}`],
      );
      const [p] = await q<{ agencia_ativa_id: string }>(
        "select agencia_ativa_id from pessoas where id = $1",
        [semVinculo.id],
      );
      const cargos = await q<{ chave: string }>(
        "select c.chave from membros m join cargos c on c.id = m.cargo_id where m.pessoa_id = $1",
        [semVinculo.id],
      );
      return { id, ativa: p.agencia_ativa_id, cargos };
    });
    expect(r.ativa).toBe(r.id);
    expect(r.cargos).toEqual([{ chave: "dono" }]);
  });

  it("criar_agencia exige login", async () => {
    await expect(
      como(null, null, (q) => q("select criar_agencia('X', 'xxx')")),
    ).rejects.toThrow(/permission denied/);
  });

  it("trocar_agencia só para agência onde há vínculo", async () => {
    await expect(
      como(c.pessoas.freela, c.agA, (q) =>
        q("select trocar_agencia($1)", [c.agB]),
      ),
    ).resolves.toBeDefined();
    await expect(
      como(c.pessoas.designerA, c.agA, (q) =>
        q("select trocar_agencia($1)", [c.agB]),
      ),
    ).rejects.toThrow(/não tem acesso/);
  });

  it("hook do token grava a agência ativa e cai para outro vínculo se ela deixar de valer", async () => {
    const hook = async (pessoa: Pessoa) =>
      (
        await db.query<{ ev: { claims: Record<string, unknown> } }>(
          "select public.custom_access_token_hook($1) as ev",
          [
            {
              user_id: pessoa.id,
              claims: { sub: pessoa.id, role: "authenticated" },
            },
          ],
        )
      ).rows[0].ev.claims;

    expect((await hook(c.pessoas.donoA)).agencia_id).toBe(c.agA);
    expect(await hook(c.pessoas.semVinculo)).not.toHaveProperty("agencia_id");

    await db.query("savepoint hook");
    try {
      await db.query("update pessoas set agencia_ativa_id = $1 where id = $2", [
        c.agB,
        c.pessoas.freela.id,
      ]);
      expect((await hook(c.pessoas.freela)).agencia_id).toBe(c.agB);
      await db.query(
        "update membros set ativo = false where pessoa_id = $1 and agencia_id = $2",
        [c.pessoas.freela.id, c.agB],
      );
      expect((await hook(c.pessoas.freela)).agencia_id).toBe(c.agA);
    } finally {
      await db.query("rollback to savepoint hook");
    }
  });

  it("usuário logado não chama o hook nem as funções internas", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select public.custom_access_token_hook('{}'::jsonb)"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select app.criar_agencia_para($1, 'X', 'xxx-yyy')", [
          c.pessoas.donoA.id,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("convites", () => {
  async function convidar(
    por: Pessoa,
    email: string,
    cargo: string,
    cliente: string | null = null,
  ) {
    return como(por, c.agA, (q) =>
      q<{ id: string }>(
        "insert into convites (agencia_id, email, cargo_id, cliente_id, acesso) values ($1, $2, $3, $4, $5) returning id",
        [c.agA, email, cargo, cliente, { pode_aprovar: true }],
      ),
    );
  }

  it("atendimento convida contato de cliente, mas não equipe", async () => {
    await expect(
      convidar(
        c.pessoas.atendA,
        "contato@agrosul.com",
        c.cargosA.cliente,
        c.clientes.agroSul,
      ),
    ).resolves.toHaveLength(1);
    await expect(
      convidar(c.pessoas.atendA, "nova@vetor.com", c.cargosA.designer),
    ).rejects.toThrow(/row-level security/);
  });

  it("convite de cliente exige o cliente", async () => {
    await expect(
      convidar(c.pessoas.donoA, "x@cliente.com", c.cargosA.cliente),
    ).rejects.toThrow(/precisa indicar o cliente/);
  });

  it("aceite só pelo dono do e-mail e cria vínculo e acesso", async () => {
    await db.query("savepoint convite");
    try {
      const { rows } = await db.query<{ id: string }>(
        "insert into convites (agencia_id, email, cargo_id, cliente_id, acesso) values ($1, $2, $3, $4, $5) returning id",
        [
          c.agA,
          c.pessoas.semVinculo.email,
          c.cargosA.cliente,
          c.clientes.aurora,
          { pode_aprovar: true },
        ],
      );
      const convite = rows[0].id;

      await expect(
        como(c.pessoas.designerA, c.agA, (q) =>
          q("select aceitar_convite($1)", [convite]),
        ),
      ).rejects.toThrow(/outro e-mail/);

      const resultado = await como(c.pessoas.semVinculo, null, async (q) => {
        await q("select aceitar_convite($1)", [convite]);
        // depois do aceite, com o token já renovado para a agência A:
        await q("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({
            sub: c.pessoas.semVinculo.id,
            role: "authenticated",
            agencia_id: c.agA,
          }),
        ]);
        return q<{ id: string }>("select id from clientes");
      });
      expect(resultado).toEqual([{ id: c.clientes.aurora }]);
    } finally {
      await db.query("rollback to savepoint convite");
    }
  });
});
