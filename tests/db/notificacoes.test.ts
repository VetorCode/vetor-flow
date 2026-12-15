/**
 * Notificações: quem é avisado quando a etapa chega, é devolvida, é atribuída, quando há
 * pedido para triar e quando alguém comenta. Cada pessoa vê só os seus avisos.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import {
  criarCenario,
  fluxoComEtapaAtendimento,
  type Cenario,
  type Pessoa,
} from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await fluxoComEtapaAtendimento(db, c.agA);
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
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 40, 'pedir_autorizacao')",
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

type Aviso = {
  tipo: string;
  titulo: string;
  texto: string | null;
  tarefa_id: string | null;
  pedido_id: string | null;
};
const avisosDe = async (q: Consulta, p: Pessoa) => {
  await eu(p);
  return q<Aviso>(
    "select tipo, titulo, texto, tarefa_id, pedido_id from notificacoes order by criado_em, id",
  );
};

/** Pedido de 1 post, aberto e triado pela gestão. */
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
  return { pedido: p.id, peca: peca.id };
}
const etapaAtual = async (q: Consulta, peca: string) =>
  (
    await q<{ id: string; chave: string | null; tipo: string }>(
      "select t.id, c.chave, t.tipo from tarefas t left join cargos c on c.id = t.cargo_id where t.peca_id = $1 and t.status = 'em_andamento'",
      [peca],
    )
  )[0];
/** Conclui etapas (como a gestão) até chegar a uma de trabalho do cargo indicado. */
async function ate(
  q: Consulta,
  peca: string,
  chave: string,
  tipo = "trabalho",
) {
  await eu(c.pessoas.gestorA);
  for (let i = 0; i < 12; i++) {
    const a = await etapaAtual(q, peca);
    if (a.chave === chave && a.tipo === tipo) return a.id;
    await q("select concluir_tarefa($1)", [a.id]);
  }
  throw new Error("não chegou à etapa " + chave);
}

/** Conclui etapas (como a gestão) até chegar a uma etapa do tipo indicado. */
async function ateTipo(q: Consulta, peca: string, tipo: string) {
  await eu(c.pessoas.gestorA);
  for (let i = 0; i < 12; i++) {
    const a = await etapaAtual(q, peca);
    if (a.tipo === tipo) return a.id;
    await q("select concluir_tarefa($1)", [a.id]);
  }
  throw new Error("não chegou à etapa do tipo " + tipo);
}

describe("notificações", () => {
  it("o pedido novo avisa o atendimento para triar, e a primeira etapa chega a quem é responsável", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const atend = await avisosDe(q, c.pessoas.atendA);
      expect(atend.map((a) => a.tipo)).toEqual(
        expect.arrayContaining(["triagem", "sua_vez"]),
      );
      const triagem = atend.find((a) => a.tipo === "triagem")!;
      expect(triagem.pedido_id).toBe(x.pedido);
      expect(atend.find((a) => a.tipo === "sua_vez")!.titulo).toMatch(
        /^Sua vez: Atendimento · /,
      );
      // quem fez a ação não é avisado do que ele mesmo fez
      expect(
        (await avisosDe(q, c.pessoas.gestorA)).filter(
          (a) => a.pedido_id === x.pedido,
        ),
      ).toHaveLength(0);
    });
  });

  it("quando a etapa chega ao designer, ele é avisado com o link da etapa", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const etapa = await ate(q, x.peca, "designer");
      const d = (await avisosDe(q, c.pessoas.designerA)).filter(
        (a) => a.tarefa_id === etapa,
      );
      expect(d).toHaveLength(1);
      expect(d[0].tipo).toBe("sua_vez");
    });
  });

  it("a devolução avisa quem volta a ter a etapa, com o motivo", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const design = await ate(q, x.peca, "designer");
      const aprov = await ateTipo(q, x.peca, "aprovacao_interna");
      await q("select devolver_tarefa($1, 'Ajustar o logotipo')", [aprov]);
      const d = (await avisosDe(q, c.pessoas.designerA)).filter(
        (a) => a.tarefa_id === design,
      );
      expect(d.map((a) => a.tipo).sort()).toEqual(["devolvida", "sua_vez"]);
      expect(d.find((a) => a.tipo === "devolvida")!.texto).toBe(
        "Ajustar o logotipo",
      );
    });
  });

  it("sem responsável único, toda a equipe com o cargo é avisada; escalar avisa a pessoa", async () => {
    // dois designers na equipe do cliente: a etapa de design nasce sem responsável
    await db.query(
      "insert into cliente_equipe (agencia_id, cliente_id, pessoa_id) values ($1, $2, $3)",
      [c.agA, c.clientes.agroSul, c.pessoas.freela.id],
    );
    try {
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        const design = await ate(q, x.peca, "designer");
        const [{ pessoa_id }] = await q<{ pessoa_id: string | null }>(
          "select pessoa_id from tarefas where id = $1",
          [design],
        );
        expect(pessoa_id).toBeNull();
        for (const p of [c.pessoas.designerA, c.pessoas.freela]) {
          const av = (await avisosDe(q, p)).filter(
            (a) => a.tarefa_id === design,
          );
          expect(av.map((a) => a.tipo)).toEqual(["sua_vez"]);
        }
        // escalar para uma pessoa avisa só ela
        await eu(c.pessoas.gestorA);
        await q("select atribuir_tarefa($1, $2)", [
          design,
          c.pessoas.designerA.id,
        ]);
        const depois = (await avisosDe(q, c.pessoas.designerA)).filter(
          (a) => a.tarefa_id === design,
        );
        expect(depois.map((a) => a.tipo).sort()).toEqual([
          "atribuida",
          "sua_vez",
        ]);
        expect(
          (await avisosDe(q, c.pessoas.freela)).filter(
            (a) => a.tarefa_id === design,
          ),
        ).toHaveLength(1);
      });
    } finally {
      await db.query(
        "delete from cliente_equipe where pessoa_id = $1 and cliente_id = $2",
        [c.pessoas.freela.id, c.clientes.agroSul],
      );
    }
  });

  it("comentar avisa quem tem etapa na peça, menos quem comentou", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await eu(c.pessoas.designerA);
      await q(
        "insert into comentarios (agencia_id, peca_id, texto) values ($1, $2, 'Já comecei a arte')",
        [c.agA, x.peca],
      );
      const atend = (await avisosDe(q, c.pessoas.atendA)).filter(
        (a) => a.tipo === "comentario",
      );
      expect(atend).toHaveLength(1);
      expect(atend[0].texto).toBe("Já comecei a arte");
      expect(
        (await avisosDe(q, c.pessoas.designerA)).filter(
          (a) => a.tipo === "comentario",
        ),
      ).toHaveLength(0);
    });
  });

  it("cada pessoa vê só os seus avisos e só marca como lido", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      await umPost(q);
      // outra agência não vê nada
      await eu(c.pessoas.donoB);
      await q("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      expect(await q("select 1 from notificacoes")).toHaveLength(0);

      await eu(c.pessoas.atendA);
      expect(
        await q("select 1 from notificacoes where pessoa_id <> auth.uid()"),
      ).toHaveLength(0);
      const [n] = await q<{ id: string }>(
        "select id from notificacoes limit 1",
      );
      expect(
        await q(
          "update notificacoes set lida_em = now() where id = $1 returning id",
          [n.id],
        ),
      ).toHaveLength(1);
      await expect(
        t.isolado(() =>
          q("update notificacoes set titulo = 'x' where id = $1", [n.id]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() => q("delete from notificacoes where id = $1", [n.id])),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() =>
          q(
            "insert into notificacoes (agencia_id, pessoa_id, tipo, titulo) values ($1, $2, 'sua_vez', 'oi')",
            [c.agA, c.pessoas.atendA.id],
          ),
        ),
      ).rejects.toThrow(/permission denied/);

      await eu(c.pessoas.designerA);
      expect(
        await q(
          "update notificacoes set lida_em = now() where pessoa_id = $1 returning id",
          [c.pessoas.atendA.id],
        ),
      ).toHaveLength(0);
    });
  });
});
