/** Excluir tarefa: só dono e gestão; a vez passa para a próxima etapa; etapas sensíveis protegidas. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  fPost = (
    await db.query<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).rows[0].id;
  contrato = (
    await db.query<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 20)",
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

async function umPost(q: Consulta) {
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
  const tarefa = async (ordem: number) =>
    (
      await q<{ id: string }>(
        "select id from tarefas where peca_id = $1 and ordem = $2",
        [peca.id, ordem],
      )
    )[0].id;
  const status = async (ordem: number) =>
    (
      await q<{ status: string }>(
        "select status from tarefas where peca_id = $1 and ordem = $2",
        [peca.id, ordem],
      )
    )[0].status;
  return { peca: peca.id, tarefa, status };
}

describe("excluir tarefa", () => {
  it("o dono e a gestão excluem uma tarefa que ainda não começou", async () => {
    for (const quem of [c.pessoas.donoA, c.pessoas.gestorA]) {
      await como(quem, c.agA, async (q) => {
        const x = await umPost(q);
        await q("select excluir_tarefa($1)", [await x.tarefa(4)]);
        expect(await x.status(4)).toBe("cancelada");
        const [r] = await q<{ excluido_em: string | null }>(
          "select excluido_em from tarefas where id = $1",
          [await x.tarefa(4)],
        );
        expect(r.excluido_em).not.toBeNull();
      });
    }
  });

  it("excluir a tarefa da vez passa a vez para a próxima", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      expect(await x.status(1)).toBe("em_andamento");
      await q("select excluir_tarefa($1)", [await x.tarefa(1)]);
      expect(await x.status(1)).toBe("cancelada");
      expect(await x.status(2)).toBe("em_andamento");
    });
  });

  it("quem não gerencia a agência não exclui", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const alvo = await x.tarefa(4);
      for (const quem of [
        c.pessoas.atendA,
        c.pessoas.designerA,
        c.pessoas.freela,
      ]) {
        await eu(quem);
        await t.isolado(async () => {
          await expect(q("select excluir_tarefa($1)", [alvo])).rejects.toThrow(
            /Só o dono ou a gestão/,
          );
        });
      }
      await eu(c.pessoas.gestorA);
      expect(await x.status(4)).toBe("pendente");
    });
  });

  it("outra agência não alcança a tarefa", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const alvo = await x.tarefa(4);
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          email: c.pessoas.donoB.email,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      await t.isolado(async () => {
        await expect(q("select excluir_tarefa($1)", [alvo])).rejects.toThrow();
      });
    });
  });

  it("protege a etapa antes da aprovação do cliente, a concluída e a última em aberto", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      // etapa concluída não pode ser excluída
      await q("select salvar_briefing($1, $2::jsonb)", [
        x.peca,
        JSON.stringify({ objetivo: "Divulgar", mensagem_principal: "Plantio" }),
      ]);
      await q("select concluir_tarefa($1)", [await x.tarefa(1)]);
      await t.isolado(async () => {
        await expect(
          q("select excluir_tarefa($1)", [await x.tarefa(1)]),
        ).rejects.toThrow(/ainda não foi concluída/);
      });
      // exclui as intermediárias até sobrar a que vem logo antes da aprovação do cliente
      for (const o of [3, 4, 5, 7])
        await q("select excluir_tarefa($1)", [await x.tarefa(o)]);
      // a da vez (2) agora é seguida pela aprovação do cliente (6)
      expect(await x.status(2)).toBe("em_andamento");
      await t.isolado(async () => {
        await expect(
          q("select excluir_tarefa($1)", [await x.tarefa(2)]),
        ).rejects.toThrow(/aprovação do cliente/);
      });
      // a aprovação do cliente é a última aberta além da 2: excluir a 6 deixa só a 2
      await q("select excluir_tarefa($1)", [await x.tarefa(6)]);
      await t.isolado(async () => {
        await expect(
          q("select excluir_tarefa($1)", [await x.tarefa(2)]),
        ).rejects.toThrow(/última tarefa em aberto/);
      });
    });
  });
});

describe("prazo da tarefa", () => {
  it("gestão e atendimento mudam o prazo; o designer não", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const alvo = await x.tarefa(4);
      await q("select definir_prazo_tarefa($1, $2)", [alvo, "2026-12-30"]);
      const [r] = await q<{ prazo: string }>(
        "select prazo::text from tarefas where id = $1",
        [alvo],
      );
      expect(r.prazo).toBe("2026-12-30");
      await q("select definir_prazo_tarefa($1, null)", [alvo]);
      await eu(c.pessoas.designerA);
      await t.isolado(async () => {
        await expect(
          q("select definir_prazo_tarefa($1, $2)", [alvo, "2026-12-31"]),
        ).rejects.toThrow(/Só o dono/);
      });
    });
  });
});
