/**
 * Cliente marcado nos comentários das etapas dele: vê só essa conversa, responde e anexa arquivos.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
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

async function umaPeca(q: Consulta) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Campanha') returning id",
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
  const [tarefa] = await q<{ id: string }>(
    "select id from tarefas where peca_id = $1 order by ordem limit 1",
    [peca.id],
  );
  return { peca: peca.id, tarefa: tarefa.id };
}
const tarefaDe = async (q: Consulta, peca: string, titulo: string) =>
  (
    await q<{ id: string }>(
      "select id from tarefas where peca_id = $1 and titulo = $2 order by ordem limit 1",
      [peca, titulo],
    )
  )[0].id;

describe("cliente marcado em comentário", () => {
  it("na etapa do cliente a marcação vale; nas internas, não", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const briefing = await tarefaDe(q, x.peca, "Briefing");
      const design = await tarefaDe(q, x.peca, "Design");
      const ins = (tarefa: string, texto: string) =>
        q<{ id: string; visivel_cliente: boolean; mencoes: string[] }>(
          "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, $4, $5) returning id, visivel_cliente, mencoes",
          [c.agA, x.peca, tarefa, texto, [c.pessoas.clienteA.id]],
        );
      const [ok] = await ins(briefing, "Pode confirmar o público?");
      expect(ok.mencoes).toEqual([c.pessoas.clienteA.id]);
      expect(ok.visivel_cliente).toBe(true);
      const [interno] = await ins(design, "Ajuste interno");
      expect(interno.mencoes).toEqual([]);
      expect(interno.visivel_cliente).toBe(false);

      // o cliente vê só a conversa em que foi marcado
      await eu(c.pessoas.clienteA);
      const vistos = await q<{ texto: string }>(
        "select texto from comentarios where peca_id = $1",
        [x.peca],
      );
      expect(vistos.map((v) => v.texto)).toEqual(["Pode confirmar o público?"]);
      const [aviso] = await q<{ tipo: string }>(
        "select tipo from notificacoes where peca_id = $1",
        [x.peca],
      );
      expect(aviso.tipo).toBe("mencao");
      const [conv] = await q<{ r: { titulo: string } | null }>(
        "select conversa_da_peca($1) as r",
        [x.peca],
      );
      expect(conv.r?.titulo).toBeTruthy();
    });
  });

  it("o cliente responde só onde foi marcado, e a equipe é avisada", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const briefing = await tarefaDe(q, x.peca, "Briefing");
      // sem marcação, não responde
      await eu(c.pessoas.clienteA);
      await expect(
        t.isolado(() =>
          q(
            "insert into comentarios (agencia_id, peca_id, tarefa_id, texto) values ($1, $2, $3, 'oi')",
            [c.agA, x.peca, briefing],
          ),
        ),
      ).rejects.toThrow();
    });
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const briefing = await tarefaDe(q, x.peca, "Briefing");
      await q(
        "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, 'Valide, por favor', $4)",
        [c.agA, x.peca, briefing, [c.pessoas.clienteA.id]],
      );
      await eu(c.pessoas.clienteA);
      const [resp] = await q<{
        visivel_cliente: boolean;
        autor_cliente: boolean;
        mencoes: string[];
      }>(
        "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, 'Validado', $4) returning visivel_cliente, autor_cliente, mencoes",
        [c.agA, x.peca, briefing, [c.pessoas.donoA.id]],
      );
      // o cliente não marca ninguém
      expect(resp).toEqual({
        visivel_cliente: true,
        autor_cliente: true,
        mencoes: [],
      });
      // a equipe que o marcou é avisada e enxerga a resposta
      await eu(c.pessoas.atendA);
      expect(
        await q(
          "select 1 from comentarios where peca_id = $1 and autor_cliente",
          [x.peca],
        ),
      ).toHaveLength(1);
    });
  });

  it("outra agência e outro cliente não enxergam a conversa", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const briefing = await tarefaDe(q, x.peca, "Briefing");
      await q(
        "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, 'Valide', $4)",
        [c.agA, x.peca, briefing, [c.pessoas.clienteA.id]],
      );
      await q("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          email: c.pessoas.donoB.email,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      expect(await q("select 1 from comentarios")).toHaveLength(0);
    });
  });
});

describe("anexos do comentário", () => {
  it("só o autor anexa, na pasta certa, e só quem enxerga o comentário vê o arquivo", async () => {
    const atend = c.pessoas.atendA;
    const q: Consulta = (sql, params) =>
      persistente(atend, c.agA, sql, params ?? []) as never;
    const x = await umaPeca(q);
    const briefing = await tarefaDe(q, x.peca, "Briefing");
    const design = await tarefaDe(q, x.peca, "Design");
    const novo = async (tarefa: string, texto: string, marca: string[]) =>
      (
        await q<{ id: string }>(
          "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, $4, $5) returning id",
          [c.agA, x.peca, tarefa, texto, marca],
        )
      )[0].id;
    const aberto = await novo(briefing, "Segue o material", [
      c.pessoas.clienteA.id,
    ]);
    const interno = await novo(design, "Referência interna", []);
    const pasta = (com: string) =>
      `${c.agA}/comentarios/${c.clientes.agroSul}/${com}/a-ref.png`;
    const subiu = (cam: string) =>
      db.query(
        "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
        [cam],
      );
    const anexar = (p: Pessoa, com: string, cam: string, nome = "ref.png") =>
      persistente(
        p,
        c.agA,
        "select anexar_arquivo_comentario($1, $2, $3, 1000, 'image/png')",
        [com, cam, nome],
      );

    // arquivo que ainda não subiu
    await expect(anexar(atend, aberto, pasta(aberto))).rejects.toThrow();
    await subiu(pasta(aberto));
    // pasta de outro comentário
    await subiu(pasta(interno));
    await expect(anexar(atend, aberto, pasta(interno))).rejects.toThrow();
    // quem não escreveu o comentário não anexa nele (nem o cliente marcado)
    await expect(
      anexar(c.pessoas.designerA, aberto, pasta(aberto)),
    ).rejects.toThrow();
    await expect(
      anexar(c.pessoas.clienteA, aberto, pasta(aberto)),
    ).rejects.toThrow();
    await anexar(atend, aberto, pasta(aberto));
    await anexar(atend, interno, pasta(interno), "interno.png");

    const nomes = async (p: Pessoa) =>
      (
        (await persistente(
          p,
          c.agA,
          "select nome from comentario_anexos order by nome",
          [],
        )) as { nome: string }[]
      ).map((r) => r.nome);
    expect(await nomes(atend)).toEqual(["interno.png", "ref.png"]);
    // o cliente marcado só vê o anexo da conversa dele
    expect(await nomes(c.pessoas.clienteA)).toEqual(["ref.png"]);
    // quem não é da equipe do cliente não vê nenhum
    expect(await nomes(c.pessoas.freela)).toEqual([]);
  });
});
