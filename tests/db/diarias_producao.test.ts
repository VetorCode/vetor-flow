/**
 * Diárias · etapa 2: equipe, checklist, B-roll e roteiro de cada diária.
 * Só a equipe do cliente lê; só quem tria pedidos escreve (por funções); exclusão lógica.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let dia: string; // confirmada
let dia2: string; // confirmada, mesmo cliente
let recusada: string;

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const chamar = <T>(p: P, sql: string, args: unknown[], ag?: string) =>
  persistente<T>(p, ag ?? c.agA, sql, args);

async function criarDiaria(status: string, data: string) {
  return (
    await db.query<{ id: string }>(
      "insert into diarias (agencia_id, cliente_id, data, local, descricao, cobertura, status) values ($1, $2, $3, 'Fazenda Boa Vista', 'Filmar a colheita', 'direto', $4) returning id",
      [c.agA, c.clientes.agroSul, data, status],
    )
  ).rows[0].id;
}

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  dia = await criarDiaria("confirmada", "2099-07-10");
  dia2 = await criarDiaria("confirmada", "2099-07-11");
  recusada = await criarDiaria("recusada", "2099-07-12");
});
afterAll(() => t.encerrar());

const ler = (p: P, tabela: string, ag = c.agA) =>
  como(p, ag, (q) => q(`select id from public.${tabela}`));

describe("equipe da diária", () => {
  it("quem tria cadastra, edita e remove; copia a equipe para outra diária sem repetir", async () => {
    const id = (
      await chamar<{ salvar_equipe_diaria: string }>(
        c.pessoas.atendA,
        "select salvar_equipe_diaria($1, null, 'Diretor de fotografia', 'Ana', '(65) 99999-0000')",
        [dia],
      )
    )[0].salvar_equipe_diaria;
    await chamar(
      c.pessoas.atendA,
      "select salvar_equipe_diaria($1, null, 'Drone', null, null)",
      [dia],
    );
    await chamar(
      c.pessoas.gestorA,
      "select salvar_equipe_diaria($1, $2, 'Diretor de fotografia', 'Ana Souza', null)",
      [dia, id],
    );
    const r = await db.query(
      "select nome, contato from diaria_equipe where id = $1",
      [id],
    );
    expect(r.rows[0]).toMatchObject({ nome: "Ana Souza", contato: null });
    const copia = await chamar<{ copiar_equipe_diaria: number }>(
      c.pessoas.atendA,
      "select copiar_equipe_diaria($1, $2)",
      [dia, dia2],
    );
    expect(copia[0].copiar_equipe_diaria).toBe(2);
    const de_novo = await chamar<{ copiar_equipe_diaria: number }>(
      c.pessoas.atendA,
      "select copiar_equipe_diaria($1, $2)",
      [dia, dia2],
    );
    expect(de_novo[0].copiar_equipe_diaria).toBe(0);
    await recusa(() =>
      chamar(c.pessoas.atendA, "select copiar_equipe_diaria($1, $1)", [dia]),
    );
    await chamar(c.pessoas.atendA, "select excluir_item_diaria('equipe', $1)", [
      id,
    ]);
    const vivos = await db.query(
      "select 1 from diaria_equipe where diaria_id = $1 and excluido_em is null",
      [dia],
    );
    expect(vivos.rowCount).toBe(1);
    const guardado = await db.query(
      "select 1 from diaria_equipe where id = $1 and excluido_em is not null",
      [id],
    );
    expect(guardado.rowCount).toBe(1); // exclusão lógica
  });

  it("recusa função curta e pessoa de outra diária", async () => {
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_equipe_diaria($1, null, 'x', null, null)",
        [dia],
      ),
    );
    const outra = (
      await db.query<{ id: string }>(
        "select id from diaria_equipe where diaria_id = $1 limit 1",
        [dia2],
      )
    ).rows[0].id;
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_equipe_diaria($1, $2, 'Operador', null, null)",
        [dia, outra],
      ),
    );
  });
});

describe("checklist, B-roll e roteiro", () => {
  it("checklist padrão só entra uma vez; marcar feito; excluir", async () => {
    const n = await chamar<{ checklist_padrao_diaria: number }>(
      c.pessoas.atendA,
      "select checklist_padrao_diaria($1)",
      [dia],
    );
    expect(n[0].checklist_padrao_diaria).toBe(16);
    await recusa(() =>
      chamar(c.pessoas.atendA, "select checklist_padrao_diaria($1)", [dia]),
    );
    const item = (
      await db.query<{ id: string }>(
        "select id from diaria_checklist where diaria_id = $1 limit 1",
        [dia],
      )
    ).rows[0].id;
    await chamar(
      c.pessoas.atendA,
      "select marcar_item_diaria('checklist', $1, true)",
      [item],
    );
    const r = await db.query(
      "select feito from diaria_checklist where id = $1",
      [item],
    );
    expect(r.rows[0]).toMatchObject({ feito: true });
    await chamar(
      c.pessoas.atendA,
      "select salvar_checklist_diaria($1, null, 'Levar capa de chuva', 'logistica')",
      [dia],
    );
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_checklist_diaria($1, null, 'Item', 'inventada')",
        [dia],
      ),
    );
    await chamar(
      c.pessoas.atendA,
      "select excluir_item_diaria('checklist', $1)",
      [item],
    );
    expect(
      (
        await db.query(
          "select 1 from diaria_checklist where diaria_id = $1 and excluido_em is null",
          [dia],
        )
      ).rowCount,
    ).toBe(16);
  });

  it("B-roll: valida tipo e prioridade; marca como gravado", async () => {
    const id = (
      await chamar<{ salvar_broll_diaria: string }>(
        c.pessoas.atendA,
        "select salvar_broll_diaria($1, null, 'Plantadeira em movimento', 'maquina', 'alta')",
        [dia],
      )
    )[0].salvar_broll_diaria;
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_broll_diaria($1, null, 'Cena', 'drone', 'urgente')",
        [dia],
      ),
    );
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_broll_diaria($1, null, 'Cena', 'outro', 'alta')",
        [dia],
      ),
    );
    await chamar(
      c.pessoas.atendA,
      "select marcar_item_diaria('broll', $1, true)",
      [id],
    );
    const r = await db.query("select gravado from diaria_broll where id = $1", [
      id,
    ]);
    expect(r.rows[0]).toMatchObject({ gravado: true });
  });

  it("roteiro: ordem automática, edição e limite de tamanho", async () => {
    const a = (
      await chamar<{ salvar_roteiro_diaria: string }>(
        c.pessoas.atendA,
        "select salvar_roteiro_diaria($1, null, 'Abertura', 'Plano aberto da lavoura ao nascer do sol')",
        [dia],
      )
    )[0].salvar_roteiro_diaria;
    await chamar(
      c.pessoas.atendA,
      "select salvar_roteiro_diaria($1, null, 'Depoimento', null)",
      [dia],
    );
    const ordens = await db.query<{ ordem: number }>(
      "select ordem from diaria_roteiros where diaria_id = $1 order by ordem",
      [dia],
    );
    expect(ordens.rows.map((x) => x.ordem)).toEqual([0, 1]);
    await chamar(
      c.pessoas.atendA,
      "select salvar_roteiro_diaria($1, $2, 'Abertura (nova)', 'Texto novo')",
      [dia, a],
    );
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_roteiro_diaria($1, null, 'Longo', repeat('x', 20001))",
        [dia],
      ),
    );
  });
});

describe("acesso", () => {
  it("equipe do cliente lê; cliente, freela, outra agência e anônimo não", async () => {
    for (const tabela of [
      "diaria_equipe",
      "diaria_checklist",
      "diaria_broll",
      "diaria_roteiros",
    ]) {
      expect((await ler(c.pessoas.donoA, tabela)).length).toBeGreaterThan(0);
      expect((await ler(c.pessoas.atendA, tabela)).length).toBeGreaterThan(0);
      expect((await ler(c.pessoas.designerA, tabela)).length).toBeGreaterThan(
        0,
      );
      expect(await ler(c.pessoas.clienteA, tabela)).toHaveLength(0);
      expect(await ler(c.pessoas.freela, tabela)).toHaveLength(0);
      expect(await ler(c.pessoas.donoB, tabela, c.agB)).toHaveLength(0);
      await recusa(() =>
        como(null, null, (q) => q(`select 1 from public.${tabela}`)),
      );
    }
  });

  it("só quem tria escreve: cliente, designer, outra agência e anônimo são recusados", async () => {
    const tentar = (p: P | null, ag: string | null) => () =>
      p
        ? chamar(
            p,
            "select salvar_broll_diaria($1, null, 'Cena de teste', 'wide', 'media')",
            [dia],
            ag ?? c.agA,
          )
        : como(null, null, (q) =>
            q(
              "select salvar_broll_diaria($1, null, 'Cena de teste', 'wide', 'media')",
              [dia],
            ),
          );
    await recusa(tentar(c.pessoas.clienteA, null));
    await recusa(tentar(c.pessoas.designerA, null));
    await recusa(tentar(c.pessoas.donoB, c.agB));
    await recusa(tentar(null, null));
    const cena = (
      await db.query<{ id: string }>(
        "select id from diaria_broll where diaria_id = $1 limit 1",
        [dia],
      )
    ).rows[0].id;
    await recusa(() =>
      chamar(
        c.pessoas.clienteA,
        "select marcar_item_diaria('broll', $1, true)",
        [cena],
      ),
    );
  });

  it("ninguém escreve direto nas tabelas nem apaga", async () => {
    for (const sql of [
      "insert into public.diaria_equipe (agencia_id, diaria_id, funcao) values ($1, $2, 'Operador')",
      "insert into public.diaria_checklist (agencia_id, diaria_id, item) values ($1, $2, 'Item')",
      "insert into public.diaria_broll (agencia_id, diaria_id, descricao) values ($1, $2, 'Cena')",
      "insert into public.diaria_roteiros (agencia_id, diaria_id, titulo) values ($1, $2, 'Roteiro')",
    ])
      await recusa(() =>
        como(c.pessoas.donoA, c.agA, (q) => q(sql, [c.agA, dia])),
      );
    for (const tabela of [
      "diaria_equipe",
      "diaria_checklist",
      "diaria_broll",
      "diaria_roteiros",
    ]) {
      await recusa(() =>
        como(c.pessoas.donoA, c.agA, (q) =>
          q(`update public.${tabela} set excluido_em = now()`),
        ),
      );
      await recusa(() =>
        como(c.pessoas.donoA, c.agA, (q) => q(`delete from public.${tabela}`)),
      );
    }
  });

  it("diária recusada ou cancelada não recebe preparo", async () => {
    await recusa(() =>
      chamar(
        c.pessoas.atendA,
        "select salvar_equipe_diaria($1, null, 'Operador', null, null)",
        [recusada],
      ),
    );
    await recusa(() =>
      chamar(c.pessoas.atendA, "select checklist_padrao_diaria($1)", [
        recusada,
      ]),
    );
  });
});
