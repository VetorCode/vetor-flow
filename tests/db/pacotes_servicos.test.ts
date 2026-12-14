/** Pacotes de serviços: gestor e dono montam; comercial só lê; outra agência e cliente não veem. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let servico: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
  servico = (
    await db.query<{ id: string }>(
      "select id from servicos where agencia_id = $1 limit 1",
      [c.agA],
    )
  ).rows[0].id;
});
afterAll(() => t.encerrar());

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const itens = (extra: object = {}) =>
  JSON.stringify([
    {
      titulo: "Posts de feed",
      servico_id: servico,
      quantidade: 12,
      periodicidade: "mensal",
      valor_unitario: 1500,
      inclui: ["Arte", "Legenda"],
      ...extra,
    },
    { titulo: "Gestão de redes", quantidade: 1, valor_unitario: 800 },
  ]);
const salvar = (
  p: P,
  nome = "Social essencial",
  id: string | null = null,
  it = itens(),
) =>
  persistente<{ salvar_pacote: string }>(
    p,
    c.agA,
    "select salvar_pacote($1, $2, 'Pacote mensal', $3::jsonb)",
    [id, nome, it],
  ).then((r) => r[0].salvar_pacote);

let pacote: string;

describe("pacotes de serviços", () => {
  it("dono e gestor criam; os itens ficam gravados em ordem", async () => {
    pacote = await salvar(c.pessoas.donoA);
    await salvar(c.pessoas.gestorA, "Outro pacote");
    const i = await db.query(
      "select titulo, quantidade, valor_unitario from pacote_itens where pacote_id = $1 and excluido_em is null order by ordem",
      [pacote],
    );
    expect(i.rows.map((r) => r.titulo)).toEqual([
      "Posts de feed",
      "Gestão de redes",
    ]);
    expect(i.rows[0].quantidade).toBe(12);
  });

  it("recusa: atendimento, designer, cliente, outra agência; nome repetido; sem itens; serviço de fora", async () => {
    await recusa(() => salvar(c.pessoas.atendA, "Do atendimento"));
    await recusa(() => salvar(c.pessoas.designerA, "Do designer"));
    await recusa(() => salvar(c.pessoas.clienteA, "Do cliente"));
    await recusa(() => salvar(c.pessoas.donoA, "social ESSENCIAL"));
    await recusa(() => salvar(c.pessoas.donoA, "Vazio", null, "[]"));
    const alheio = (
      await db.query<{ id: string }>(
        "select id from servicos where agencia_id = $1 limit 1",
        [c.agB],
      )
    ).rows[0].id;
    await recusa(() =>
      salvar(
        c.pessoas.donoA,
        "Com serviço alheio",
        null,
        itens({ servico_id: alheio }),
      ),
    );
  });

  it("editar troca os itens; os antigos saem por exclusão lógica", async () => {
    await salvar(
      c.pessoas.gestorA,
      "Social essencial",
      pacote,
      JSON.stringify([{ titulo: "Só um item", valor_unitario: 10 }]),
    );
    const ativos = await db.query(
      "select titulo from pacote_itens where pacote_id = $1 and excluido_em is null",
      [pacote],
    );
    expect(ativos.rows).toHaveLength(1);
    const todos = await db.query(
      "select 1 from pacote_itens where pacote_id = $1",
      [pacote],
    );
    expect(todos.rows).toHaveLength(3);
  });

  it("quem vê: dono, gestor e comercial; designer, cliente e outra agência não", async () => {
    const q = "select id from public.pacotes_servicos";
    expect((await como(c.pessoas.donoA, c.agA, (x) => x(q))).length).toBe(2);
    expect((await como(c.pessoas.atendA, c.agA, (x) => x(q))).length).toBe(2);
    expect((await como(c.pessoas.designerA, c.agA, (x) => x(q))).length).toBe(
      0,
    );
    expect((await como(c.pessoas.clienteA, c.agA, (x) => x(q))).length).toBe(0);
    expect((await como(c.pessoas.donoB, c.agB, (x) => x(q))).length).toBe(0);
    const qi = "select id from public.pacote_itens";
    expect((await como(c.pessoas.atendA, c.agA, (x) => x(qi))).length).toBe(3);
    expect((await como(c.pessoas.designerA, c.agA, (x) => x(qi))).length).toBe(
      0,
    );
  });

  it("excluir: só dono e gestor; some da lista e não volta", async () => {
    await recusa(() =>
      persistente(c.pessoas.atendA, c.agA, "select excluir_pacote($1)", [
        pacote,
      ]),
    );
    await recusa(() =>
      persistente(c.pessoas.donoB, c.agB, "select excluir_pacote($1)", [
        pacote,
      ]),
    );
    await persistente(c.pessoas.gestorA, c.agA, "select excluir_pacote($1)", [
      pacote,
    ]);
    const q = "select id from public.pacotes_servicos";
    expect((await como(c.pessoas.donoA, c.agA, (x) => x(q))).length).toBe(1);
    await recusa(() =>
      persistente(c.pessoas.gestorA, c.agA, "select excluir_pacote($1)", [
        pacote,
      ]),
    );
    // o nome liberado pode ser usado de novo
    await salvar(c.pessoas.donoA, "Social essencial");
  });
});
