/**
 * Comentários da equipe em cada peça: quem vê e escreve, vínculo com etapa e versão, remoção lógica.
 */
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
const comentar = (
  q: Consulta,
  peca: string,
  texto: string,
  tarefa: string | null = null,
  versao: string | null = null,
) =>
  q<{ id: string }>(
    "insert into comentarios (agencia_id, peca_id, tarefa_id, versao_id, texto) values ($1, $2, $3, $4, $5) returning id",
    [c.agA, peca, tarefa, versao, texto],
  );

describe("comentários", () => {
  it("a equipe do cliente escreve e lê; quem não é da equipe, o contato do cliente e outra agência não", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const [com] = await comentar(
        q,
        x.peca,
        "  Cliente quer o logo maior  ",
        x.tarefa,
      );
      const [r] = await q<{
        texto: string;
        cliente_id: string;
        criado_por: string;
      }>(
        "select texto, cliente_id, criado_por from comentarios where id = $1",
        [com.id],
      );
      expect(r).toEqual({
        texto: "Cliente quer o logo maior",
        cliente_id: c.clientes.agroSul,
        criado_por: c.pessoas.atendA.id,
      });
      await eu(c.pessoas.designerA);
      expect(
        await q("select 1 from comentarios where peca_id = $1", [x.peca]),
      ).toHaveLength(1);
      await comentar(q, x.peca, "Entendido, ajusto hoje");
      await eu(c.pessoas.freela); // designer da agência fora da equipe do cliente
      expect(
        await q("select 1 from comentarios where peca_id = $1", [x.peca]),
      ).toHaveLength(0);
      await expect(t.isolado(() => comentar(q, x.peca, "oi"))).rejects.toThrow(
        /row-level security|não encontrada/i,
      );
    });
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from comentarios"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.donoB, c.agB, "select 1 from comentarios"),
    ).toBe(0);
  });

  it("texto vazio é recusado e a etapa e a versão têm de ser da mesma peça", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const a = await umaPeca(q);
      const b = await umaPeca(q);
      await expect(t.isolado(() => comentar(q, a.peca, "   "))).rejects.toThrow(
        /comentarios_texto_check/,
      );
      await expect(
        t.isolado(() => comentar(q, a.peca, "oi", b.tarefa)),
      ).rejects.toThrow(/etapa não é desta peça/);
      await comentar(q, a.peca, "oi", a.tarefa);
    });
  });

  it("quem escreveu (ou a gestão) remove; os outros não; o texto não se edita nem se apaga de verdade", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaPeca(q);
      await eu(c.pessoas.designerA);
      const [mine] = await comentar(q, x.peca, "Do designer");
      await eu(c.pessoas.atendA);
      expect(
        await q(
          "update comentarios set excluido_em = now() where id = $1 returning id",
          [mine.id],
        ),
      ).toHaveLength(0);
      await expect(
        t.isolado(() =>
          q("update comentarios set texto = 'outro' where id = $1", [mine.id]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() => q("delete from comentarios where id = $1", [mine.id])),
      ).rejects.toThrow(/permission denied/);
      await eu(c.pessoas.designerA);
      expect(
        await q(
          "update comentarios set excluido_em = now() where id = $1 returning id",
          [mine.id],
        ),
      ).toHaveLength(1);
      const [outro] = await comentar(q, x.peca, "Outro");
      await eu(c.pessoas.gestorA);
      expect(
        await q(
          "update comentarios set excluido_em = now() where id = $1 returning id",
          [outro.id],
        ),
      ).toHaveLength(1);
    });
  });

  it("comentar e remover ficam no histórico", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const [com] = await comentar(q, x.peca, "Registro");
      await q("update comentarios set excluido_em = now() where id = $1", [
        com.id,
      ]);
      await eu(c.pessoas.gestorA);
      const r = await q<{ acao: string }>(
        "select acao from atividades where tabela = 'comentarios' and registro_id = $1 order by criado_em, id",
        [com.id],
      );
      expect(r.map((a) => a.acao)).toEqual(["criar", "excluir"]);
    });
  });
});
