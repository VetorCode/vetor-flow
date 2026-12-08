/**
 * Triagem como tarefa do atendimento e referências (links e arquivos) do pedido e da peça.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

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

async function novoPedido(q: Consulta, cliente = c.clientes.agroSul) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Campanha') returning id",
    [c.agA, cliente],
  );
  return p.id;
}
const caminhoDe = (cliente: string, pedido: string) =>
  `${c.agA}/pedidos/${cliente}/${pedido}/${randomUUID()}-moodboard.pdf`;

describe("triagem como tarefa do atendimento", () => {
  it("o pedido nasce com o atendimento da equipe do cliente e prazo de 1 dia útil", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const id = await novoPedido(q);
      const [r] = await q<{ responsavel: string | null; prazo_ok: boolean }>(
        "select triagem_responsavel_id as responsavel, prazo_triagem = app.somar_dias_uteis(app.hoje(), 1) as prazo_ok from pedidos where id = $1",
        [id],
      );
      expect(r).toEqual({ responsavel: c.pessoas.atendA.id, prazo_ok: true });
    });
  });

  it("cliente sem atendimento na equipe: sem dono, mas com prazo (quem tria pega na fila)", async () => {
    await t.isolado(async () => {
      await db.query(
        "update cliente_equipe set excluido_em = now() where cliente_id = $1 and pessoa_id = $2",
        [c.clientes.agroSul, c.pessoas.atendA.id],
      );
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const id = await novoPedido(q);
        const [r] = await q<{
          responsavel: string | null;
          prazo: string | null;
        }>(
          "select triagem_responsavel_id as responsavel, prazo_triagem::text as prazo from pedidos where id = $1",
          [id],
        );
        expect(r.responsavel).toBeNull();
        expect(r.prazo).not.toBeNull();
      });
    });
  });

  it("dono e prazo da triagem não são escritos por quem cria o pedido", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await expect(
        t.isolado(() =>
          q(
            "insert into pedidos (agencia_id, cliente_id, titulo, triagem_responsavel_id) values ($1, $2, 'x', $3)",
            [c.agA, c.clientes.agroSul, c.pessoas.gestorA.id],
          ),
        ),
      ).rejects.toThrow(/permission denied/);
      const id = await novoPedido(q);
      await expect(
        t.isolado(() =>
          q("update pedidos set prazo_triagem = '2030-01-01' where id = $1", [
            id,
          ]),
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("a peça começa direto no Briefing, sem etapa de Atendimento", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const id = await novoPedido(q);
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        id,
        contrato,
        JSON.stringify([
          { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
        ]),
      ]);
      const r = await q<{ titulo: string; status: string }>(
        "select t.titulo, t.status from tarefas t join pecas p on p.id = t.peca_id where p.pedido_id = $1 order by t.ordem limit 2",
        [id],
      );
      expect(r).toEqual([
        { titulo: "Briefing", status: "em_andamento" },
        { titulo: "Conteúdo", status: "pendente" },
      ]);
    });
  });
});

describe("referências do pedido e da peça", () => {
  it("equipe do cliente anexa link e arquivo; o cliente da equipe vê, quem não é da equipe não", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await q(
        "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'Pasta no Drive', 'https://drive.google.com/drive/folders/abc')",
        [c.agA, pedido],
      );
      await q(
        "insert into referencias (agencia_id, pedido_id, tipo, titulo, caminho, tamanho, tipo_mime) values ($1, $2, 'arquivo', 'moodboard.pdf', $3, 1200, 'application/pdf')",
        [c.agA, pedido, caminhoDe(c.clientes.agroSul, pedido)],
      );
      const r = await q<{ cliente_id: string }>(
        "select cliente_id from referencias where pedido_id = $1",
        [pedido],
      );
      expect(r).toHaveLength(2);
      expect(r.every((x) => x.cliente_id === c.clientes.agroSul)).toBe(true);
      await eu(c.pessoas.designerA);
      expect(
        await q("select 1 from referencias where pedido_id = $1", [pedido]),
      ).toHaveLength(2);
      await eu(c.pessoas.freela); // designer da agência, mas fora da equipe do cliente
      expect(
        await q("select 1 from referencias where pedido_id = $1", [pedido]),
      ).toHaveLength(0);
      await expect(
        t.isolado(() =>
          q(
            "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'x', 'https://x.com')",
            [c.agA, pedido],
          ),
        ),
      ).rejects.toThrow(/row-level security|não encontrado/i);
    });
    // contato do cliente e outra agência não veem
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from referencias"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.donoB, c.agB, "select 1 from referencias"),
    ).toBe(0);
  });

  it("link precisa ser http(s) e arquivo, estar na pasta do pedido", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      const link = (url: string) =>
        q(
          "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'x', $3)",
          [c.agA, pedido, url],
        );
      await expect(
        t.isolado(() => link("javascript:alert(1)")),
      ).rejects.toThrow(/referencias_url_check/);
      await expect(
        t.isolado(() => link("ftp://servidor/arquivo")),
      ).rejects.toThrow(/referencias_url_check/);
      await expect(
        t.isolado(() => link("https://com espaço.com")),
      ).rejects.toThrow(/referencias_url_check/);
      await link("http://exemplo.com.br/ref?x=1");
      const arquivo = (caminho: string) =>
        q(
          "insert into referencias (agencia_id, pedido_id, tipo, titulo, caminho) values ($1, $2, 'arquivo', 'a.pdf', $3)",
          [c.agA, pedido, caminho],
        );
      await expect(
        t.isolado(() =>
          arquivo(`${c.agA}/pedidos/${c.clientes.aurora}/${pedido}/a.pdf`),
        ),
      ).rejects.toThrow(/pasta deste pedido/);
      await expect(
        t.isolado(() =>
          arquivo(`${c.agA}/pecas/${c.clientes.agroSul}/${pedido}/a.pdf`),
        ),
      ).rejects.toThrow(/pasta deste pedido/);
      await arquivo(caminhoDe(c.clientes.agroSul, pedido));
      // link com caminho (ou arquivo com url) é recusado
      await expect(
        t.isolado(() =>
          q(
            "insert into referencias (agencia_id, pedido_id, tipo, titulo, url, caminho) values ($1, $2, 'link', 'x', 'https://a.com', 'b')",
            [c.agA, pedido],
          ),
        ),
      ).rejects.toThrow(/referencias_check/);
    });
  });

  it("referência de peça: a peça tem de ser do pedido; pedido encerrado não recebe", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const a = await novoPedido(q);
      const b = await novoPedido(q);
      await q("select triar_pedido($1, $2, $3::jsonb)", [
        a,
        contrato,
        JSON.stringify([
          { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
        ]),
      ]);
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [a],
      );
      await q(
        "insert into referencias (agencia_id, pedido_id, peca_id, tipo, titulo, url) values ($1, $2, $3, 'link', 'Ref da peça', 'https://exemplo.com')",
        [c.agA, a, peca.id],
      );
      await expect(
        t.isolado(() =>
          q(
            "insert into referencias (agencia_id, pedido_id, peca_id, tipo, titulo, url) values ($1, $2, $3, 'link', 'x', 'https://exemplo.com')",
            [c.agA, b, peca.id],
          ),
        ),
      ).rejects.toThrow(/não é deste pedido/);
      await q("select cancelar_pedido($1)", [a]);
      await expect(
        t.isolado(() =>
          q(
            "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'x', 'https://exemplo.com')",
            [c.agA, a],
          ),
        ),
      ).rejects.toThrow(/encerrado/);
    });
  });

  it("quem anexou (ou a gestão e a triagem) descarta; os outros não, e nada é apagado de verdade", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await eu(c.pessoas.designerA);
      const [ref] = await q<{ id: string }>(
        "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'Do designer', 'https://exemplo.com') returning id",
        [c.agA, pedido],
      );
      await eu(c.pessoas.freela);
      expect(
        await q(
          "update referencias set excluido_em = now() where id = $1 returning id",
          [ref.id],
        ),
      ).toHaveLength(0);
      await eu(c.pessoas.atendA); // tem pedidos.triar
      expect(
        await q(
          "update referencias set excluido_em = now() where id = $1 returning id",
          [ref.id],
        ),
      ).toHaveLength(1);
      await expect(
        t.isolado(() =>
          q("update referencias set titulo = 'outro' where id = $1", [ref.id]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() => q("delete from referencias where id = $1", [ref.id])),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("o arquivo no Storage segue a equipe do cliente", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      const nome = caminhoDe(c.clientes.agroSul, pedido);
      await q(
        "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
        [nome],
      );
      expect(
        await q("select 1 from storage.objects where name = $1", [nome]),
      ).toHaveLength(1);
      await eu(c.pessoas.freela); // fora da equipe do cliente
      expect(
        await q("select 1 from storage.objects where name = $1", [nome]),
      ).toHaveLength(0);
      await expect(
        t.isolado(() =>
          q(
            "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
            [caminhoDe(c.clientes.agroSul, pedido)],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });
    await db.query(
      "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
      [`${c.agA}/pedidos/${c.clientes.agroSul}/${randomUUID()}/x.pdf`],
    );
    expect(
      await contar(
        c.pessoas.clienteA,
        c.agA,
        "select 1 from storage.objects where name like $1",
        [`${c.agA}/pedidos/%`],
      ),
    ).toBe(0);
  });

  it("anexar e descartar ficam no histórico", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      const [ref] = await q<{ id: string }>(
        "insert into referencias (agencia_id, pedido_id, tipo, titulo, url) values ($1, $2, 'link', 'Drive', 'https://exemplo.com') returning id",
        [c.agA, pedido],
      );
      await q("update referencias set excluido_em = now() where id = $1", [
        ref.id,
      ]);
      await eu(c.pessoas.gestorA);
      const r = await q<{ acao: string }>(
        "select acao from atividades where tabela = 'referencias' and registro_id = $1 order by criado_em, id",
        [ref.id],
      );
      expect(r.map((x) => x.acao)).toEqual(["criar", "excluir"]);
    });
  });
});
