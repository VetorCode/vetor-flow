/** O cliente anexa arquivo ao próprio pedido do portal (em triagem), e só a ele. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, persistente } = t;
let c: Cenario;
let pedido: string;
let caminho: string;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const anexar = (p: P, ag: string, ped: string, cam: string, nome = "ref.png") =>
  persistente(
    p,
    ag,
    "select anexar_arquivo_pedido_portal($1, $2, $3, $4, 'image/png')",
    [ped, cam, nome, 1000],
  );

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const r = await persistente<{ id: string }>(
    c.pessoas.clienteA,
    c.agA,
    "select solicitar_pedido($1, 'Post', 'Precisamos de um post novo para o Dia do Campo.', null, null, '{}') as id",
    [c.clientes.agroSul],
  );
  pedido = (Array.isArray(r) ? r[0] : (r as { rows: { id: string }[] }).rows[0])
    .id;
  caminho = `${c.agA}/pedidos/${c.clientes.agroSul}/${pedido}/abc-ref.png`;
});
afterAll(() => t.encerrar());

describe("anexo do pedido pelo portal", () => {
  it("só anexa arquivo que realmente subiu para a pasta do pedido", async () => {
    await recusa(() => anexar(c.pessoas.clienteA, c.agA, pedido, caminho));
    await db.query(
      "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
      [caminho],
    );
    await anexar(c.pessoas.clienteA, c.agA, pedido, caminho);
    const r = await db.query(
      "select tipo, titulo, criado_por from referencias where pedido_id = $1",
      [pedido],
    );
    expect(r.rows).toEqual([
      { tipo: "arquivo", titulo: "ref.png", criado_por: c.pessoas.clienteA.id },
    ]);
  });

  it("caminho fora da pasta do pedido é recusado", async () => {
    const fora = `${c.agA}/pedidos/${c.clientes.agroSul}/outro/abc-ref.png`;
    await db.query(
      "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
      [fora],
    );
    await recusa(() => anexar(c.pessoas.clienteA, c.agA, pedido, fora));
  });

  it("a equipe e outra agência não usam o caminho do cliente; a equipe vê o anexo", async () => {
    await recusa(() => anexar(c.pessoas.atendA, c.agA, pedido, caminho));
    await recusa(() => anexar(c.pessoas.donoB, c.agB, pedido, caminho));
    const r = await persistente<{ n: number }>(
      c.pessoas.atendA,
      c.agA,
      "select count(*)::int as n from referencias where pedido_id = $1",
      [pedido],
    );
    expect(
      (Array.isArray(r) ? r[0] : (r as { rows: { n: number }[] }).rows[0]).n,
    ).toBe(1);
  });

  it("depois da triagem o cliente não anexa mais", async () => {
    await db.query("update pedidos set estado = 'em_producao' where id = $1", [
      pedido,
    ]);
    await recusa(() =>
      anexar(c.pessoas.clienteA, c.agA, pedido, caminho, "outro.png"),
    );
  });
});
