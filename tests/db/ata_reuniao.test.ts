/** Ata de reunião e pendências: quem registra, quem decide, quem vê. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let membro: Record<"gestorA" | "designerA", string>;
let reuniao: string;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const rpc = (p: P, sql: string, args: unknown[] = []) =>
  persistente(p, c.agA, sql, args);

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
    await rpc(
      c.pessoas.atendA,
      "select salvar_lead(null, 'Fazenda X', null, null, null, 'indicacao', null, null, null, null, null) as id",
    )
  )[0] as { id: string };
  reuniao = (
    (await rpc(
      c.pessoas.atendA,
      "select agendar_reuniao(null, 'comercial', 'Diagnóstico', $1, null, '2099-03-02T13:00:00Z', 60, null, null, null, $2::uuid[], 'nenhuma', 1) as id",
      [lead.id, [membro.gestorA]],
    )) as { id: string }[]
  )[0].id;
});
afterAll(() => t.encerrar());

describe("ata e pendências", () => {
  it("participante registra a ata e a reunião vira realizada; designer de fora não", async () => {
    await recusa(() =>
      rpc(c.pessoas.designerA, "select salvar_ata($1, 'x', 'y')", [reuniao]),
    );
    await rpc(
      c.pessoas.gestorA,
      "select salvar_ata($1, 'Falamos do funil', 'Fechar em março')",
      [reuniao],
    );
    const r = await db.query(
      "select status, ata, decisoes from reunioes where id = $1",
      [reuniao],
    );
    expect(r.rows[0]).toMatchObject({
      status: "realizada",
      ata: "Falamos do funil",
      decisoes: "Fechar em março",
    });
    await recusa(() =>
      rpc(c.pessoas.donoB, "select salvar_ata($1, 'x', 'y')", [reuniao]),
    );
  });

  let pend: string;
  it("sugerir pendência avisa o responsável, que passa a ver a reunião", async () => {
    pend = (
      (await rpc(
        c.pessoas.atendA,
        "select sugerir_pendencia($1, 'Enviar proposta', $2, '2099-03-10') as id",
        [reuniao, membro.designerA],
      )) as { id: string }[]
    )[0].id;
    const n = await db.query(
      "select titulo from notificacoes where pessoa_id = $1 and tipo = 'reuniao'",
      [c.pessoas.designerA.id],
    );
    expect(n.rows.some((x) => x.titulo.includes("aprovar"))).toBe(true);
    expect(
      await como(c.pessoas.designerA, c.agA, (q) =>
        q("select id from public.reunioes"),
      ),
    ).toHaveLength(1);
    expect(
      await como(c.pessoas.designerA, c.agA, (q) =>
        q("select id from public.reuniao_pendencias"),
      ),
    ).toHaveLength(1);
    await recusa(() =>
      rpc(
        c.pessoas.designerA,
        "select sugerir_pendencia($1, 'Outra', $2, null)",
        [reuniao, membro.designerA],
      ),
    );
  });

  it("só o responsável decide; recusa exige motivo; aceita pode ser concluída só por ele", async () => {
    await recusa(() =>
      rpc(c.pessoas.atendA, "select decidir_pendencia($1, 'aceita', null)", [
        pend,
      ]),
    );
    await recusa(() =>
      rpc(c.pessoas.designerA, "select decidir_pendencia($1, 'recusada', '')", [
        pend,
      ]),
    );
    await recusa(() =>
      rpc(c.pessoas.designerA, "select concluir_pendencia($1)", [pend]),
    );
    await rpc(
      c.pessoas.designerA,
      "select decidir_pendencia($1, 'aceita', null)",
      [pend],
    );
    await recusa(() =>
      rpc(
        c.pessoas.designerA,
        "select decidir_pendencia($1, 'recusada', 'mudei')",
        [pend],
      ),
    );
    await recusa(() =>
      rpc(c.pessoas.atendA, "select remover_pendencia($1)", [pend]),
    );
    await recusa(() =>
      rpc(c.pessoas.atendA, "select concluir_pendencia($1)", [pend]),
    );
    await rpc(c.pessoas.designerA, "select concluir_pendencia($1)", [pend]);
    const r = await db.query(
      "select situacao from reuniao_pendencias where id = $1",
      [pend],
    );
    expect(r.rows[0].situacao).toBe("concluida");
    const aviso = await db.query(
      "select titulo from notificacoes where pessoa_id = $1 and titulo = 'Pendência aceita'",
      [c.pessoas.atendA.id],
    );
    expect(aviso.rows).toHaveLength(1);
  });

  it("remover só sugestões ainda não decididas; outra agência não vê", async () => {
    const p2 = (
      (await rpc(
        c.pessoas.atendA,
        "select sugerir_pendencia($1, 'Ligar de volta', $2, null) as id",
        [reuniao, membro.gestorA],
      )) as { id: string }[]
    )[0].id;
    await rpc(c.pessoas.atendA, "select remover_pendencia($1)", [p2]);
    await recusa(() =>
      rpc(c.pessoas.atendA, "select remover_pendencia($1)", [p2]),
    );
    expect(
      await como(c.pessoas.donoB, c.agB, (q) =>
        q("select id from public.reuniao_pendencias"),
      ),
    ).toHaveLength(0);
  });
});
