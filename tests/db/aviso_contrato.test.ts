/** Aviso de contrato a vencer: marcos 90/75/60/30/vencido, uma vez cada, para quem cuida do contrato. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db } = t;
let c: Cenario;
let contrato: string;

const gerar = async (hoje: string) =>
  Number(
    (await db.query("select app.gerar_avisos_contratos($1::date) as n", [hoje]))
      .rows[0].n,
  );
const avisos = async () =>
  (
    await db.query(
      "select pessoa_id, titulo from notificacoes where tipo = 'contrato'",
    )
  ).rows;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
  contrato = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio, vigencia_fim) values ($1, $2, 'Social 2026', 'ativo', '2026-01-01', '2027-03-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
});
afterAll(() => t.encerrar());

describe("aviso de contrato a vencer", () => {
  it("fora da janela de 90 dias não avisa", async () => {
    expect(await gerar("2026-11-01")).toBe(0);
    expect(await avisos()).toHaveLength(0);
  });

  it("no marco de 90 dias avisa o comercial e o dono, e não o designer nem o cliente; repetir não duplica", async () => {
    expect(await gerar("2026-12-05")).toBe(1); // faltam 86 dias → marco 90
    const quem = (await avisos()).map((a) => a.pessoa_id);
    expect(quem).toContain(c.pessoas.atendA.id);
    expect(quem).toContain(c.pessoas.donoA.id);
    expect(quem).not.toContain(c.pessoas.designerA.id);
    expect(quem).not.toContain(c.pessoas.clienteA.id);
    const antes = (await avisos()).length;
    expect(await gerar("2026-12-06")).toBe(0);
    expect(await gerar("2026-12-20")).toBe(1); // 71 dias → marco 75, aviso novo
    expect((await avisos()).length).toBeGreaterThan(antes);
  });

  it("cada marco avisa uma vez e o texto traz os dias", async () => {
    await db.query("delete from notificacoes where tipo = 'contrato'");
    await db.query("delete from contrato_avisos");
    expect(await gerar("2026-12-15")).toBe(1); // 76 dias → marco 90
    expect(await gerar("2026-12-30")).toBe(1); // 61 dias → marco 75
    expect(await gerar("2027-01-05")).toBe(1); // 55 dias → marco 60
    expect(await gerar("2027-01-31")).toBe(1); // 29 dias → marco 30
    expect(await gerar("2027-02-15")).toBe(0); // ainda marco 30
    expect(await gerar("2027-03-01")).toBe(1); // vence hoje → marco 0
    expect(await gerar("2027-03-02")).toBe(0);
    const titulos = (await avisos()).map((a) => a.titulo);
    expect(titulos.some((x) => String(x).includes("vence hoje"))).toBe(true);
  });

  it("renovar (mudar o fim) reabre os marcos; contrato encerrado ou sem fim não avisa", async () => {
    await db.query(
      "update contratos set vigencia_fim = '2027-06-01' where id = $1",
      [contrato],
    );
    expect(await gerar("2027-03-10")).toBe(1); // 83 dias, novo fim
    await db.query("update contratos set status = 'encerrado' where id = $1", [
      contrato,
    ]);
    await db.query("delete from contrato_avisos");
    expect(await gerar("2027-05-30")).toBe(0);
    await db.query(
      "update contratos set status = 'ativo', vigencia_fim = null where id = $1",
      [contrato],
    );
    expect(await gerar("2027-05-30")).toBe(0);
  });

  it("outra agência não recebe aviso deste contrato", async () => {
    await db.query(
      "update contratos set vigencia_fim = '2027-06-01' where id = $1",
      [contrato],
    );
    await db.query("delete from notificacoes where tipo = 'contrato'");
    await db.query("delete from contrato_avisos");
    await gerar("2027-05-25");
    const donoB = (await avisos()).filter(
      (a) => a.pessoa_id === c.pessoas.donoB.id,
    );
    expect(donoB).toHaveLength(0);
  });
});
