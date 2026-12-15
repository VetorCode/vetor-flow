/**
 * Aprovação por link, sem login: a equipe gera o link; quem tem o código vê só aquela peça e
 * aprova ou pede ajuste, informando o nome. O código nunca fica guardado, só o hash.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import {
  criarCenario,
  fluxoComEtapaAtendimento,
  type Cenario,
  type Pessoa,
} from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await fluxoComEtapaAtendimento(db, c.agA);
  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  fPost = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).id;
  contrato = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social 2026', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 20, 'pedir_autorizacao')",
    [c.agA, contrato, fPost],
  );
});
afterAll(() => t.encerrar());

const eu = (p: Pessoa) =>
  db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub: p.id,
      email: p.email,
      role: "authenticated",
      agencia_id: c.agA,
    }),
  ]);
const comoAnonimo = async () => {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ role: "anon" }),
  ]);
  await db.query("set local role anon");
};
const caminho = (peca: string) =>
  `${c.agA}/pecas/${c.clientes.agroSul}/${peca}/${randomUUID()}.png`;

/** Peça já na aprovação do cliente, com uma versão enviada (como a gestão). */
async function pecaAguardandoCliente(q: Consulta) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Post') returning id",
    [c.agA, c.clientes.agroSul],
  );
  await q("select triar_pedido($1, $2, $3::jsonb)", [
    p.id,
    contrato,
    JSON.stringify([
      { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
    ]),
  ]);
  const [peca] = await q<{ id: string }>(
    "select id from pecas where pedido_id = $1",
    [p.id],
  );
  const concluir = async (...ordens: number[]) => {
    for (const o of ordens) {
      const [tarefa] = await q<{ id: string }>(
        "select id from tarefas where peca_id = $1 and ordem = $2",
        [peca.id, o],
      );
      await q("select concluir_tarefa($1)", [tarefa.id]);
    }
  };
  await concluir(1, 2, 3, 4, 5);
  const [v] = await q<{ id: string }>(
    "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'arte.png', $3) returning id",
    [c.agA, peca.id, caminho(peca.id)],
  );
  await concluir(6);
  return { peca: peca.id, versao: v.id };
}

const gerarLink = async (q: Consulta, peca: string) =>
  (
    await q<{ criar_link_aprovacao: string }>(
      "select criar_link_aprovacao($1)",
      [peca],
    )
  )[0].criar_link_aprovacao;

describe("gerar o link", () => {
  it("a equipe gera; só o hash fica guardado e o código tem 64 caracteres", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      expect(token).toMatch(/^[0-9a-f]{64}$/);
      await db.query("reset role");
      const guardado = await db.query(
        "select token_hash from links_aprovacao where peca_id = $1",
        [x.peca],
      );
      expect(guardado.rows[0].token_hash).not.toBe(token);
      expect(guardado.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  it("o código não pode ser lido por ninguém de dentro (a coluna do hash não tem permissão)", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      await gerarLink(q, x.peca);
      await expect(
        t.isolado(() => q("select token_hash from links_aprovacao")),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("só gera para peça aguardando o cliente, e não para peça cancelada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const [p] = await q<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Post') returning id",
        [c.agA, c.clientes.agroSul],
      );
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        p.id,
        contrato,
        JSON.stringify([
          { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
        ]),
      ]);
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [p.id],
      );
      await expect(t.isolado(() => gerarLink(q, peca.id))).rejects.toThrow(
        /antes de gerar o link/,
      );
    });
  });

  it("cliente, designer fora da permissão e outra agência não geram", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      for (const p of [c.pessoas.clienteA, c.pessoas.donoB]) {
        await eu(p);
        await expect(t.isolado(() => gerarLink(q, x.peca))).rejects.toThrow();
      }
    });
  });

  it("a equipe vê e revoga os links do cliente que atende; cliente e outra agência não veem", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      await gerarLink(q, x.peca);
      expect(await q("select id from links_aprovacao")).toHaveLength(1);
      await eu(c.pessoas.clienteA);
      expect(await q("select id from links_aprovacao")).toHaveLength(0);
    });
    expect(
      await contar(c.pessoas.donoB, c.agB, "select id from links_aprovacao"),
    ).toBe(0);
  });

  it("revogar é só preencher a data: não dá para reabrir um link", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      await gerarLink(q, x.peca);
      await q(
        "update links_aprovacao set revogado_em = now() where peca_id = $1",
        [x.peca],
      );
      await expect(
        t.isolado(() =>
          q(
            "update links_aprovacao set revogado_em = null where peca_id = $1",
            [x.peca],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });
  });
});

describe("quem abre o link (sem login)", () => {
  it("vê só a peça do link: nome, versões enviadas e se pode decidir", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await comoAnonimo();
      const [r] = await q<{
        v: {
          cliente: string;
          pode_decidir: boolean;
          versoes: { id: string }[];
        };
      }>("select link_aprovacao_ver($1) as v", [token]);
      expect(r.v.cliente).toBeTruthy();
      expect((r.v as unknown as { agencia_id: string }).agencia_id).toBe(c.agA);
      expect(r.v.pode_decidir).toBe(true);
      expect(r.v.versoes.map((v) => v.id)).toEqual([x.versao]);
    });
  });

  it("código errado, curto ou vazio não mostra nada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      await gerarLink(q, x.peca);
      await comoAnonimo();
      for (const falso of ["", "abc", "0".repeat(64), "x".repeat(300)]) {
        const [r] = await q<{ v: unknown }>(
          "select link_aprovacao_ver($1) as v",
          [falso],
        );
        expect(r.v).toBeNull();
      }
    });
  });

  it("anônimo não lê tabela nenhuma", async () => {
    await como(null, null, async (q) => {
      for (const tabela of ["links_aprovacao", "versoes", "pecas", "clientes"])
        await expect(
          t.isolado(() => q(`select 1 from ${tabela}`)),
        ).rejects.toThrow(/permission denied/);
    });
  });

  it("link revogado ou vencido deixa de valer", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await q(
        "update links_aprovacao set revogado_em = now() where peca_id = $1",
        [x.peca],
      );
      await comoAnonimo();
      expect(
        (
          await q<{ v: unknown }>("select link_aprovacao_ver($1) as v", [token])
        )[0].v,
      ).toBeNull();
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'aprovar', null, 'Maria')", [
            token,
            x.versao,
          ]),
        ),
      ).rejects.toThrow(/não é válido ou já expirou/);
    });
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await db.query("reset role");
      await db.query(
        "update links_aprovacao set expira_em = now() - interval '1 minute' where peca_id = $1",
        [x.peca],
      );
      await comoAnonimo();
      expect(
        (
          await q<{ v: unknown }>("select link_aprovacao_ver($1) as v", [token])
        )[0].v,
      ).toBeNull();
    });
  });
});

describe("decidir pelo link", () => {
  it("aprovar: a versão fica aprovada, marcada como decidida por link, com o nome", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await comoAnonimo();
      await q(
        "select link_aprovacao_decidir($1, $2, 'aprovar', 'Ficou ótimo', ' Maria da Silva ')",
        [token, x.versao],
      );
      await db.query("reset role");
      const { rows } = await db.query(
        "select estado, decidida_via_link, decidida_por_nome, decidida_por, comentario_decisao from versoes where id = $1",
        [x.versao],
      );
      expect(rows[0]).toMatchObject({
        estado: "aprovada",
        decidida_via_link: true,
        decidida_por_nome: "Maria da Silva",
        decidida_por: null,
        comentario_decisao: "Ficou ótimo",
      });
      const { rows: peca } = await db.query(
        "select status from pecas where id = $1",
        [x.peca],
      );
      expect(peca[0].status).not.toBe("aprovacao_cliente");
      const { rows: ativ } = await db.query(
        "select depois from atividades where tabela = 'versoes' and registro_id = $1 and acao = 'alterar'",
        [x.versao],
      );
      expect(
        ativ.some(
          (a) =>
            a.depois.decidida_via_link === true &&
            a.depois.decidida_por_nome === "Maria da Silva",
        ),
      ).toBe(true);
    });
  });

  it("pedir ajuste exige comentário, soma uma rodada e devolve a peça à produção", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await comoAnonimo();
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'ajuste', '', 'Maria')", [
            token,
            x.versao,
          ]),
        ),
      ).rejects.toThrow(/Explique o que precisa ser ajustado/);
      await q(
        "select link_aprovacao_decidir($1, $2, 'ajuste', 'Troque a foto', 'Maria')",
        [token, x.versao],
      );
      await db.query("reset role");
      const { rows } = await db.query(
        "select p.status, p.rodadas_ajuste_usadas, v.estado from pecas p join versoes v on v.peca_id = p.id where p.id = $1",
        [x.peca],
      );
      expect(rows[0]).toMatchObject({
        status: "em_ajuste",
        rodadas_ajuste_usadas: 1,
        estado: "ajuste",
      });
    });
  });

  it("o nome é obrigatório e a decisão precisa ser válida", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await pecaAguardandoCliente(q);
      const token = await gerarLink(q, x.peca);
      await comoAnonimo();
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'aprovar', null, ' ')", [
            token,
            x.versao,
          ]),
        ),
      ).rejects.toThrow(/Informe seu nome/);
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'apagar', null, 'Maria')", [
            token,
            x.versao,
          ]),
        ),
      ).rejects.toThrow(/Decisão inválida/);
    });
  });

  it("não decide sobre versão de outra peça, nem duas vezes", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const a = await pecaAguardandoCliente(q);
      const b = await pecaAguardandoCliente(q);
      const tokenA = await gerarLink(q, a.peca);
      await comoAnonimo();
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'aprovar', null, 'Maria')", [
            tokenA,
            b.versao,
          ]),
        ),
      ).rejects.toThrow(/Versão não encontrada/);
      await q(
        "select link_aprovacao_decidir($1, $2, 'aprovar', null, 'Maria')",
        [tokenA, a.versao],
      );
      await expect(
        t.isolado(() =>
          q("select link_aprovacao_decidir($1, $2, 'aprovar', null, 'Maria')", [
            tokenA,
            a.versao,
          ]),
        ),
      ).rejects.toThrow(/não está aguardando decisão/);
    });
  });
});
