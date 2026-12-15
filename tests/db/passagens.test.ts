/** Passagem automática entre áreas: contrato novo → revisar; ativo → kickoff → ficha → operação. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let contrato: string;
type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const rpc = (p: P, sql: string, args: unknown[] = []) =>
  persistente(p, c.agA, sql, args);
const abertas = async () =>
  (
    await db.query(
      "select tipo, area, situacao, prazo from passagens where contrato_id = $1 order by criado_em",
      [contrato],
    )
  ).rows;
const avisos = async (pessoa: string) =>
  (
    await db.query(
      "select titulo from notificacoes where pessoa_id = $1 and tipo = 'passagem'",
      [pessoa],
    )
  ).rows;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  // contrato nascido de proposta (proposta_id preenchido), como na aprovação
  const prop = (
    await db.query("select id from propostas where agencia_id = $1 limit 1", [
      c.agA,
    ])
  ).rows[0]?.id;
  contrato = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio, vigencia_fim) values ($1, $2, 'Social', 'rascunho', '2026-12-01', '2027-12-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  void prop;
});
afterAll(() => t.encerrar());

describe("passagens entre áreas", () => {
  it("ativar o contrato abre o kickoff para o atendimento e avisa quem é da área", async () => {
    await db.query("update contratos set status = 'ativo' where id = $1", [
      contrato,
    ]);
    const p = await abertas();
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({
      tipo: "kickoff",
      area: "atendimento",
      situacao: "aberta",
    });
    expect((await avisos(c.pessoas.atendA.id)).length).toBe(1);
    expect((await avisos(c.pessoas.designerA.id)).length).toBe(0);
    expect((await avisos(c.pessoas.clienteA.id)).length).toBe(0);
  });

  it("quem é da área vê; designer, cliente e outra agência não", async () => {
    expect(
      await como(c.pessoas.atendA, c.agA, (q) =>
        q("select id from public.passagens"),
      ),
    ).toHaveLength(1);
    expect(
      await como(c.pessoas.donoA, c.agA, (q) =>
        q("select id from public.passagens"),
      ),
    ).toHaveLength(1);
    expect(
      await como(c.pessoas.designerA, c.agA, (q) =>
        q("select id from public.passagens"),
      ),
    ).toHaveLength(0);
    expect(
      await como(c.pessoas.clienteA, c.agA, (q) =>
        q("select id from public.passagens"),
      ),
    ).toHaveLength(0);
    expect(
      await como(c.pessoas.donoB, c.agB, (q) =>
        q("select id from public.passagens"),
      ),
    ).toHaveLength(0);
  });

  it("concluir o kickoff abre a validação da ficha; concluí-la abre a operação", async () => {
    const id = (
      await db.query(
        "select id from passagens where contrato_id = $1 and tipo = 'kickoff'",
        [contrato],
      )
    ).rows[0].id;
    await recusa(() =>
      rpc(c.pessoas.designerA, "select concluir_passagem($1)", [id]),
    );
    await rpc(c.pessoas.atendA, "select assumir_passagem($1)", [id]);
    await rpc(c.pessoas.atendA, "select concluir_passagem($1)", [id]);
    await recusa(() =>
      rpc(c.pessoas.atendA, "select concluir_passagem($1)", [id]),
    );
    let p = await abertas();
    expect(p.map((x) => x.tipo)).toEqual(["kickoff", "validar_ficha"]);
    const ficha = (
      await db.query(
        "select id from passagens where contrato_id = $1 and tipo = 'validar_ficha'",
        [contrato],
      )
    ).rows[0].id;
    await rpc(c.pessoas.atendA, "select concluir_passagem($1)", [ficha]);
    p = await abertas();
    expect(p.map((x) => `${x.tipo}:${x.area}`)).toEqual([
      "kickoff:atendimento",
      "validar_ficha:atendimento",
      "receber_operacao:operacao",
    ]);
    expect(p[2].situacao).toBe("aberta");
  });

  it("renovação (cliente que já teve contrato) não repete o kickoff", async () => {
    const novo = (
      await db.query(
        "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social 2', 'rascunho', '2027-12-02') returning id",
        [c.agA, c.clientes.agroSul],
      )
    ).rows[0].id;
    await db.query("update contratos set status = 'ativo' where id = $1", [
      novo,
    ]);
    expect(
      (await db.query("select 1 from passagens where contrato_id = $1", [novo]))
        .rows,
    ).toHaveLength(0);
  });

  it("projeto (pagamento único) vai direto para a operação, sem kickoff", async () => {
    const proj = (
      await db.query(
        "insert into contratos (agencia_id, cliente_id, titulo, tipo, status, vigencia_inicio, vigencia_fim) values ($1, $2, 'Filme', 'projeto', 'rascunho', '2026-12-01', '2027-01-30') returning id",
        [c.agA, c.clientes.agroSul],
      )
    ).rows[0].id;
    await db.query("update contratos set status = 'ativo' where id = $1", [
      proj,
    ]);
    const p = (
      await db.query(
        "select tipo, area from passagens where contrato_id = $1",
        [proj],
      )
    ).rows;
    expect(p).toEqual([{ tipo: "receber_operacao", area: "operacao" }]);
    // sem aviso de renovação
    const antes = (
      await db.query(
        "select count(*)::int as n from contrato_avisos where contrato_id = $1",
        [proj],
      )
    ).rows[0].n;
    await db.query("select app.gerar_avisos_contratos('2026-12-15')");
    const depois = (
      await db.query(
        "select count(*)::int as n from contrato_avisos where contrato_id = $1",
        [proj],
      )
    ).rows[0].n;
    expect(depois).toBe(antes);
  });
});
