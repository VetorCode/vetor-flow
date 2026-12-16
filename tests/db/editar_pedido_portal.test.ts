/** O cliente edita o próprio pedido do portal enquanto está em triagem, e só ele. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, persistente } = t;
let c: Cenario;
let pedido: string;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const editar = (
  p: P,
  ag: string,
  titulo = "Post novo",
  briefing = "Agora quero um carrossel de cinco telas.",
  prazo: string | null = null,
) =>
  persistente(
    p,
    ag,
    "select editar_pedido_portal($1, $2, $3, 'Mais visitas', $4)",
    [pedido, titulo, briefing, prazo],
  );

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const r = await persistente<{ id: string }>(
    c.pessoas.clienteA,
    c.agA,
    "select solicitar_pedido($1, 'Post', 'Precisamos de um post novo para o Dia do Campo.', null, current_date + 10, '{}') as id",
    [c.clientes.agroSul],
  );
  pedido = (Array.isArray(r) ? r[0] : (r as { rows: { id: string }[] }).rows[0])
    .id;
});
afterAll(() => t.encerrar());

describe("cliente edita o pedido do portal", () => {
  it("o autor muda título, briefing, objetivo e prazo sugerido na triagem", async () => {
    await editar(
      c.pessoas.clienteA,
      c.agA,
      "Post novo",
      undefined,
      "2999-01-10",
    );
    const r = await db.query(
      "select titulo, briefing, objetivo, prazo_sugerido::text as prazo, prazo_situacao from pedidos where id = $1",
      [pedido],
    );
    expect(r.rows[0]).toEqual({
      titulo: "Post novo",
      briefing: "Agora quero um carrossel de cinco telas.",
      objetivo: "Mais visitas",
      prazo: "2999-01-10",
      prazo_situacao: "aguardando",
    });
  });

  it("valida título, briefing e prazo no passado", async () => {
    await recusa(() => editar(c.pessoas.clienteA, c.agA, "x"));
    await recusa(() => editar(c.pessoas.clienteA, c.agA, "Ok", "curto"));
    await recusa(() =>
      editar(c.pessoas.clienteA, c.agA, "Ok", undefined, "2000-01-01"),
    );
  });

  it("equipe e outra agência não editam pelo portal", async () => {
    await recusa(() => editar(c.pessoas.atendA, c.agA));
    await recusa(() => editar(c.pessoas.donoB, c.agB));
  });

  it("depois que o atendimento definiu o prazo, o prazo do cliente não muda", async () => {
    await db.query(
      "update pedidos set prazo_situacao = 'confirmado', prazo_prometido = prazo_sugerido where id = $1",
      [pedido],
    );
    await editar(
      c.pessoas.clienteA,
      c.agA,
      "Post final",
      undefined,
      "2999-02-20",
    );
    const r = await db.query(
      "select titulo, prazo_sugerido::text as prazo from pedidos where id = $1",
      [pedido],
    );
    expect(r.rows[0]).toEqual({ titulo: "Post final", prazo: "2999-01-10" });
  });

  it("depois da triagem o cliente não edita mais", async () => {
    await db.query("update pedidos set estado = 'em_producao' where id = $1", [
      pedido,
    ]);
    await recusa(() => editar(c.pessoas.clienteA, c.agA, "Outro título"));
  });
});
