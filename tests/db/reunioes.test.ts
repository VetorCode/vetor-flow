/** Reuniões: agendar (pontual ou em série), participantes recebem aviso, quem vê e quem cancela. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let membro: Record<"donoA" | "gestorA" | "atendA" | "designerA", string>;
let lead: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
  const m = async (p: string) =>
    (
      await db.query<{ id: string }>(
        "select id from membros where agencia_id = $1 and pessoa_id = $2",
        [c.agA, p],
      )
    ).rows[0].id;
  membro = {
    donoA: await m(c.pessoas.donoA.id),
    gestorA: await m(c.pessoas.gestorA.id),
    atendA: await m(c.pessoas.atendA.id),
    designerA: await m(c.pessoas.designerA.id),
  };
  lead = (
    await persistente<{ salvar_lead: string }>(
      c.pessoas.atendA,
      c.agA,
      "select salvar_lead(null, 'Fazenda Boa Vista', null, null, null, 'indicacao', null, null, null, null, null)",
    )
  )[0].salvar_lead;
});
afterAll(() => t.encerrar());

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

const agendar = (
  p: P,
  o: {
    id?: string | null;
    tipo?: string;
    lead?: string | null;
    cliente?: string | null;
    inicio?: string;
    participantes?: string[];
    recorrencia?: string;
    repeticoes?: number;
    titulo?: string;
  } = {},
) =>
  persistente<{ agendar_reuniao: string }>(
    p,
    c.agA,
    "select agendar_reuniao($1, $2, $3, $4, $5, $6, 45, 'https://meet.example/abc', null, 'Pauta', $7::uuid[], $8, $9)",
    [
      o.id ?? null,
      o.tipo ?? "comercial",
      o.titulo ?? "Diagnóstico",
      o.lead === undefined ? lead : o.lead,
      o.cliente ?? null,
      o.inicio ?? "2099-03-02T13:00:00Z",
      o.participantes ?? [membro.gestorA],
      o.recorrencia ?? "nenhuma",
      o.repeticoes ?? 1,
    ],
  ).then((r) => r[0].agendar_reuniao);

const ver = (p: P) =>
  como(p, c.agA, (q) => q("select id, status from public.reunioes"));

let r1: string;

describe("reuniões", () => {
  it("o comercial agenda com o lead; o participante recebe aviso", async () => {
    r1 = await agendar(c.pessoas.atendA);
    const n = await db.query(
      "select titulo, tipo from notificacoes where pessoa_id = $1 and tipo = 'reuniao'",
      [c.pessoas.gestorA.id],
    );
    expect(n.rows).toHaveLength(1);
    expect(n.rows[0].titulo).toContain("Diagnóstico");
  });

  it("quem vê: criador, participante, comercial, gestor e dono; designer, cliente e outra agência não", async () => {
    expect(await ver(c.pessoas.atendA)).toHaveLength(1);
    expect(await ver(c.pessoas.gestorA)).toHaveLength(1);
    expect(await ver(c.pessoas.donoA)).toHaveLength(1);
    expect(await ver(c.pessoas.designerA)).toHaveLength(0);
    expect(await ver(c.pessoas.clienteA)).toHaveLength(0);
    expect(
      await como(c.pessoas.donoB, c.agB, (q) =>
        q("select id from public.reunioes"),
      ),
    ).toHaveLength(0);
    // o designer passa a ver quando é convidado
    await agendar(c.pessoas.atendA, {
      titulo: "Alinhamento",
      participantes: [membro.designerA],
      inicio: "2099-03-03T13:00:00Z",
    });
    expect(await ver(c.pessoas.designerA)).toHaveLength(1);
  });

  it("recusa: designer agenda comercial, tipo ou data inválidos, cliente de fora, participante de fora", async () => {
    await recusa(() => agendar(c.pessoas.designerA, { titulo: "Do designer" }));
    await recusa(() => agendar(c.pessoas.clienteA, { titulo: "Do cliente" }));
    await recusa(() => agendar(c.pessoas.atendA, { tipo: "estranho" }));
    await recusa(() => agendar(c.pessoas.atendA, { titulo: "x" }));
    await recusa(() => agendar(c.pessoas.atendA, { lead: null }));
    await recusa(() =>
      agendar(c.pessoas.atendA, { tipo: "cliente", lead: null }),
    );
    const alheio = (
      await db.query<{ id: string }>(
        "select id from membros where agencia_id = $1 limit 1",
        [c.agB],
      )
    ).rows[0].id;
    await recusa(() => agendar(c.pessoas.atendA, { participantes: [alheio] }));
  });

  it("reunião com cliente: só de cliente da equipe; interna dispensa cliente e lead", async () => {
    await agendar(c.pessoas.atendA, {
      tipo: "cliente",
      lead: null,
      cliente: c.clientes.agroSul,
      titulo: "Kickoff",
      inicio: "2099-03-04T13:00:00Z",
    });
    await agendar(c.pessoas.designerA, {
      tipo: "interna",
      lead: null,
      titulo: "Daily",
      inicio: "2099-03-05T13:00:00Z",
      participantes: [],
    });
  });

  it("semanal gera uma reunião por semana, na mesma hora local, numa série", async () => {
    await agendar(c.pessoas.atendA, {
      titulo: "Semanal",
      inicio: "2099-04-06T13:00:00Z",
      recorrencia: "semanal",
      repeticoes: 4,
    });
    const r = await db.query(
      "select inicio, serie_id from reunioes where titulo = 'Semanal' order by inicio",
    );
    expect(r.rows).toHaveLength(4);
    expect(new Set(r.rows.map((x) => x.serie_id)).size).toBe(1);
    expect(
      new Date(r.rows[1].inicio).getTime() -
        new Date(r.rows[0].inicio).getTime(),
    ).toBe(7 * 24 * 3600 * 1000);
    await recusa(() =>
      agendar(c.pessoas.atendA, { recorrencia: "semanal", repeticoes: 99 }),
    );
    await recusa(() =>
      agendar(c.pessoas.atendA, {
        id: r1,
        recorrencia: "semanal",
        repeticoes: 2,
      }),
    );
  });

  it("alterar muda os dados, os participantes e avisa; só criador e quem gerencia", async () => {
    await agendar(c.pessoas.atendA, {
      id: r1,
      inicio: "2099-03-02T15:00:00Z",
      participantes: [membro.donoA],
    });
    const p = await db.query(
      "select m.pessoa_id from reuniao_participantes rp join membros m on m.id = rp.membro_id where rp.reuniao_id = $1 and rp.excluido_em is null",
      [r1],
    );
    expect(p.rows.map((x) => x.pessoa_id)).toEqual([c.pessoas.donoA.id]);
    const aviso = await db.query(
      "select titulo from notificacoes where pessoa_id = $1 and tipo = 'reuniao'",
      [c.pessoas.donoA.id],
    );
    expect(aviso.rows[0].titulo).toContain("alterada");
    await recusa(() => agendar(c.pessoas.designerA, { id: r1 }));
  });

  it("cancelar uma ou a série; concluir; encerrada não muda mais", async () => {
    const serie = await db.query(
      "select id from reunioes where titulo = 'Semanal' order by inicio",
    );
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select cancelar_reuniao($1, false)",
        [serie.rows[1].id],
      ),
    );
    const n = await persistente<{ cancelar_reuniao: number }>(
      c.pessoas.atendA,
      c.agA,
      "select cancelar_reuniao($1, true)",
      [serie.rows[1].id],
    );
    expect(n[0].cancelar_reuniao).toBe(3);
    const st = await db.query(
      "select status from reunioes where titulo = 'Semanal' order by inicio",
    );
    expect(st.rows.map((x) => x.status)).toEqual([
      "agendada",
      "cancelada",
      "cancelada",
      "cancelada",
    ]);
    await persistente(c.pessoas.atendA, c.agA, "select concluir_reuniao($1)", [
      r1,
    ]);
    await recusa(() => agendar(c.pessoas.atendA, { id: r1 }));
    await recusa(() =>
      persistente(c.pessoas.atendA, c.agA, "select concluir_reuniao($1)", [r1]),
    );
  });
});
