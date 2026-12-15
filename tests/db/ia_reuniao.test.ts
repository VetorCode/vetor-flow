/** IA na reunião: quem liga, e que só o servidor (service_role) grava o resultado, uma vez. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let membro: Record<"gestorA" | "designerA", string>;
let reuniao: string;
let semLink: string;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const rpc = (p: P, sql: string, args: unknown[] = []) =>
  persistente(p, c.agA, sql, args);
/** Roda como o servidor (service_role), dentro de um savepoint. */
async function comoServico<T>(fn: () => Promise<T>) {
  await db.query("savepoint srv");
  try {
    await db.query("set local role service_role");
    return await fn();
  } finally {
    await db.query("reset role");
    await db.query("release savepoint srv");
  }
}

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
    gestorA: await m(c.pessoas.gestorA.id),
    designerA: await m(c.pessoas.designerA.id),
  };
  const lead = (
    (await rpc(
      c.pessoas.atendA,
      "select salvar_lead(null, 'Fazenda Z', null, null, null, 'site', null, null, null, null, null) as id",
    )) as { id: string }[]
  )[0].id;
  const nova = async (link: string | null, inicio: string) =>
    (
      (await rpc(
        c.pessoas.atendA,
        "select agendar_reuniao(null, 'comercial', 'Diagnóstico', $1, null, $2, 60, $3, null, null, $4::uuid[], 'nenhuma', 1) as id",
        [lead, inicio, link, [membro.gestorA]],
      )) as { id: string }[]
    )[0].id;
  reuniao = await nova(
    "https://meet.google.com/abc-defg-hij",
    "2099-03-02T13:00:00Z",
  );
  semLink = await nova(null, "2099-03-03T13:00:00Z");
});
afterAll(() => t.encerrar());

describe("IA na reunião", () => {
  it("liga com link; sem link, designer de fora e outra agência não", async () => {
    await recusa(() =>
      rpc(
        c.pessoas.atendA,
        "select definir_ia_reuniao($1, true, 'bot1', null)",
        [semLink],
      ),
    );
    await recusa(() =>
      rpc(
        c.pessoas.designerA,
        "select definir_ia_reuniao($1, true, 'bot1', null)",
        [reuniao],
      ),
    );
    await recusa(() =>
      rpc(
        c.pessoas.donoB,
        "select definir_ia_reuniao($1, true, 'bot1', null)",
        [reuniao],
      ),
    );
    await rpc(
      c.pessoas.atendA,
      "select definir_ia_reuniao($1, true, 'bot-123', null)",
      [reuniao],
    );
    const r = await db.query(
      "select ia_participa, ia_situacao, ia_bot_id from reunioes where id = $1",
      [reuniao],
    );
    expect(r.rows[0]).toMatchObject({
      ia_participa: true,
      ia_situacao: "agendada",
      ia_bot_id: "bot-123",
    });
  });

  it("erro ao criar o bot fica registrado; desligar limpa", async () => {
    await rpc(
      c.pessoas.atendA,
      "select definir_ia_reuniao($1, true, null, 'Recall recusou')",
      [reuniao],
    );
    expect(
      (
        await db.query(
          "select ia_situacao, ia_erro from reunioes where id = $1",
          [reuniao],
        )
      ).rows[0],
    ).toMatchObject({
      ia_situacao: "erro",
      ia_erro: "Recall recusou",
    });
    await rpc(
      c.pessoas.atendA,
      "select definir_ia_reuniao($1, true, 'bot-123', null)",
      [reuniao],
    );
  });

  it("só o servidor lê o contexto e grava; usuário comum não", async () => {
    await recusa(() =>
      como(c.pessoas.atendA, c.agA, (q) =>
        q("select ia_gravar_ata('bot-123', 'x', 'y', '[]')"),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select ia_contexto_reuniao('bot-123')"),
      ),
    );
    await recusa(() =>
      como(null, null, (q) =>
        q("select ia_atualizar_situacao('bot-123', 'gravando', null)"),
      ),
    );
    const ctx = await comoServico(
      async () =>
        (await db.query("select ia_contexto_reuniao('bot-123') as j")).rows[0]
          .j,
    );
    expect(ctx.titulo).toBe("Diagnóstico");
    expect(ctx.lead).toBe("Fazenda Z");
    expect(ctx.participantes).toHaveLength(1);
  });

  it("grava ata, decisões e pendências sugeridas; avisa; repetir não duplica", async () => {
    await comoServico(() =>
      db.query("select ia_atualizar_situacao('bot-123', 'processando', null)"),
    );
    const pend = JSON.stringify([
      {
        descricao: "Enviar proposta revisada",
        responsavel: membro.designerA,
        prazo: "2099-03-10",
      },
      {
        descricao: "Sem responsável válido",
        responsavel: "nao-e-uuid",
        prazo: null,
      },
    ]);
    await comoServico(() =>
      db.query(
        "select ia_gravar_ata('bot-123', 'Resumo da conversa', 'Fechar em março', $1::jsonb)",
        [pend],
      ),
    );
    await comoServico(() =>
      db.query("select ia_gravar_ata('bot-123', 'OUTRA', 'OUTRA', $1::jsonb)", [
        pend,
      ]),
    );
    const r = (
      await db.query(
        "select status, ata, decisoes, ia_situacao from reunioes where id = $1",
        [reuniao],
      )
    ).rows[0];
    expect(r).toMatchObject({
      status: "realizada",
      ata: "Resumo da conversa",
      decisoes: "Fechar em março",
      ia_situacao: "pronta",
    });
    const ps = (
      await db.query(
        "select descricao, situacao from reuniao_pendencias where reuniao_id = $1",
        [reuniao],
      )
    ).rows;
    expect(ps).toEqual([
      { descricao: "Enviar proposta revisada", situacao: "sugerida" },
    ]);
    const aviso = await db.query(
      "select titulo from notificacoes where pessoa_id = $1 and titulo like 'Ata pronta%'",
      [c.pessoas.gestorA.id],
    );
    expect(aviso.rows).toHaveLength(1);
    const aprovar = await db.query(
      "select 1 from notificacoes where pessoa_id = $1 and titulo = 'Pendência para você aprovar'",
      [c.pessoas.designerA.id],
    );
    expect(aprovar.rows.length).toBeGreaterThan(0);
    // o responsável aprova normalmente
    const id = ps.length
      ? (
          await db.query(
            "select id from reuniao_pendencias where reuniao_id = $1",
            [reuniao],
          )
        ).rows[0].id
      : null;
    await rpc(
      c.pessoas.designerA,
      "select decidir_pendencia($1, 'aceita', null)",
      [id],
    );
  });
});
