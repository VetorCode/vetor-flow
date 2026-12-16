/**
 * Menções nos comentários: só quem enxerga o cliente é marcado e recebe o aviso.
 */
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
    "select id from tarefas where peca_id = $1 and tipo = 'trabalho' and titulo not ilike '%briefing%' order by ordem limit 1",
    [peca.id],
  );
  return { peca: peca.id, tarefa: tarefa.id };
}
describe("menções nos comentários", () => {
  it("quem enxerga o cliente é marcado e avisado; o resto é ignorado", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const [com] = await q<{ id: string }>(
        "insert into comentarios (agencia_id, peca_id, tarefa_id, texto, mencoes) values ($1, $2, $3, 'Olha isso @Designer', $4) returning id",
        [
          c.agA,
          x.peca,
          x.tarefa,
          [
            c.pessoas.designerA.id, // da equipe do cliente: vale
            c.pessoas.atendA.id, // o próprio autor: não se avisa
            c.pessoas.clienteA.id, // contato do cliente: não vale
            c.pessoas.freela.id, // designer fora da equipe do cliente: não vale
            c.pessoas.donoB.id, // outra agência: não vale
          ],
        ],
      );
      const [r] = await q<{ mencoes: string[] }>(
        "select mencoes from comentarios where id = $1",
        [com.id],
      );
      expect(r.mencoes).toEqual([c.pessoas.designerA.id]);

      await eu(c.pessoas.designerA);
      const avisos = await q<{ tipo: string; titulo: string }>(
        "select tipo, titulo from notificacoes where peca_id = $1 order by tipo",
        [x.peca],
      );
      // um aviso só (de menção), mesmo que ele também faça etapas da peça
      expect(avisos.filter((a) => a.tipo === "mencao")).toHaveLength(1);
      expect(avisos.filter((a) => a.tipo === "comentario")).toHaveLength(0);

      await eu(c.pessoas.freela);
      expect(
        await q("select 1 from notificacoes where tipo = 'mencao'"),
      ).toHaveLength(0);
    });
  });

  it("sem marcar ninguém, nada muda: a lista fica vazia", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umaPeca(q);
      const [com] = await q<{ id: string }>(
        "insert into comentarios (agencia_id, peca_id, texto) values ($1, $2, 'Sem marcar ninguém') returning id",
        [c.agA, x.peca],
      );
      const [r] = await q<{ mencoes: string[] }>(
        "select mencoes from comentarios where id = $1",
        [com.id],
      );
      expect(r.mencoes).toEqual([]);
    });
  });
});
