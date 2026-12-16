/** Prazo do pedido: o cliente sugere, o atendimento confirma ou defende outro (com justificativa). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

async function novoPedido(prazo: string | null) {
  const r = await persistente<{ id: string }>(
    c.pessoas.clienteA,
    c.agA,
    "select solicitar_pedido($1, 'Post', 'Precisamos de um post novo para o Dia do Campo.', null, $2, '{}') as id",
    [c.clientes.agroSul, prazo],
  );
  return (Array.isArray(r) ? r[0] : (r as { rows: { id: string }[] }).rows[0])
    .id;
}
const definir = (p: P, id: string, prazo: string, just: string | null = null) =>
  persistente(p, c.agA, "select definir_prazo_pedido($1, $2, $3)", [
    id,
    prazo,
    just,
  ]);
const ler = async (id: string) =>
  (
    await db.query(
      "select prazo_prometido::text as oficial, prazo_situacao as situacao, prazo_justificativa as just from pedidos where id = $1",
      [id],
    )
  ).rows[0];
const avisos = async (id: string) =>
  (
    await db.query(
      "select titulo, texto from notificacoes where pedido_id = $1 and tipo = 'prazo' and pessoa_id = $2",
      [id, c.pessoas.clienteA.id],
    )
  ).rows;

describe("prazo do pedido", () => {
  it("o atendimento confirma o prazo sugerido e o cliente é avisado", async () => {
    const id = await novoPedido("2099-12-20");
    await definir(c.pessoas.atendA, id, "2099-12-20");
    expect(await ler(id)).toEqual({
      oficial: "2099-12-20",
      situacao: "confirmado",
      just: null,
    });
    const a = await avisos(id);
    expect(a).toHaveLength(1);
    expect(a[0].titulo).toContain("Prazo confirmado");
  });

  it("outro prazo exige justificativa e o cliente vê o motivo", async () => {
    const id = await novoPedido("2099-12-20");
    await recusa(() => definir(c.pessoas.atendA, id, "2099-12-30"));
    await recusa(() => definir(c.pessoas.atendA, id, "2099-12-30", "ok"));
    await definir(
      c.pessoas.atendA,
      id,
      "2099-12-30",
      "A equipe está com a campanha de safra até o dia 27.",
    );
    expect(await ler(id)).toMatchObject({
      oficial: "2099-12-30",
      situacao: "alterado",
    });
    const a = await avisos(id);
    expect(a[0].titulo).toContain("Novo prazo");
    expect(a[0].texto).toContain("campanha de safra");
  });

  it("pedido sem sugestão: o atendimento define o prazo sem justificativa", async () => {
    const id = await novoPedido(null);
    await definir(c.pessoas.atendA, id, "2099-11-10");
    expect(await ler(id)).toMatchObject({
      oficial: "2099-11-10",
      situacao: "confirmado",
    });
  });

  it("só quem tria define; cliente e designer não; o prazo oficial não muda por update direto", async () => {
    const id = await novoPedido("2099-12-20");
    await recusa(() => definir(c.pessoas.designerA, id, "2099-12-20"));
    await recusa(() => definir(c.pessoas.clienteA, id, "2099-12-20"));
    await recusa(() =>
      como(c.pessoas.atendA, c.agA, (q) =>
        q("update pedidos set prazo_prometido = '2099-12-21' where id = $1", [
          id,
        ]),
      ),
    );
    await recusa(() => definir(c.pessoas.donoB, id, "2099-12-20"));
    expect((await ler(id)).oficial).toBeNull();
  });

  it("não aceita prazo no passado", async () => {
    const id = await novoPedido(null);
    await recusa(() => definir(c.pessoas.atendA, id, "2020-01-01"));
  });
});
