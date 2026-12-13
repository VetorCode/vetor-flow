/**
 * Botão de Emergência: o cliente aciona, a agência (dono, gestor, atendimento) é avisada e atende.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

type P = NonNullable<Parameters<typeof como>[0]>;
/** Executa como a pessoa e MANTÉM o efeito (dentro da transação do teste, desfeita no fim). */
async function persistente<T>(
  p: P,
  ag: string,
  sql: string,
  params: unknown[] = [],
) {
  const sp = `pers_${Math.random().toString(36).slice(2)}`;
  await db.query(`savepoint ${sp}`);
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({
        sub: p.id,
        email: p.email,
        role: "authenticated",
        agencia_id: ag,
      }),
    ]);
    await db.query("set local role authenticated");
    const r = (await db.query(sql, params)).rows as T[];
    await db.query("reset role");
    await db.query(`release savepoint ${sp}`);
    return r;
  } catch (e) {
    await db.query(`rollback to savepoint ${sp}`);
    await db.query("reset role");
    throw e;
  }
}
const acionar = (
  p: P,
  ag: string,
  cli: string,
  motivo = "O site da campanha caiu em pleno lançamento.",
) =>
  persistente<{ acionar_emergencia: string }>(
    p,
    ag,
    "select acionar_emergencia($1, $2, '(11) 99999-0000')",
    [cli, motivo],
  );
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

describe("emergência", () => {
  it("cliente aciona e dono, gestor e atendimento recebem o aviso; designer não", async () => {
    const r = await acionar(c.pessoas.clienteA, c.agA, c.clientes.agroSul);
    expect(r[0].acionar_emergencia).toBeTruthy();
    const { rows } = await db.query<{
      pessoa_id: string;
      tipo: string;
      titulo: string;
    }>(
      "select pessoa_id, tipo, titulo from public.notificacoes where tipo = 'emergencia' and agencia_id = $1",
      [c.agA],
    );
    const quem = rows.map((r) => r.pessoa_id);
    expect(quem).toEqual(
      expect.arrayContaining([
        c.pessoas.donoA.id,
        c.pessoas.gestorA.id,
        c.pessoas.atendA.id,
      ]),
    );
    expect(quem).not.toContain(c.pessoas.designerA.id);
    expect(quem).not.toContain(c.pessoas.clienteA.id);
    expect(rows[0].titulo).toContain("Agro Sul");
  });

  it("guarda a condição do contrato: cobrada e valor", async () => {
    const r = await db.query<{ cobrada: boolean; valor: string | null }>(
      "select cobrada, valor from public.emergencias where cliente_id = $1 and status = 'aberta'",
      [c.clientes.agroSul],
    );
    expect(r.rows[0].cobrada).toBe(false); // sem contrato com cobrança
  });

  it("o contrato define a cobrança; o cliente enxerga a condição antes de acionar", async () => {
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio, emergencia_cobrada, valor_emergencia) values ($1, $2, 'Social', 'ativo', '2026-01-01', true, 750)",
      [c.agA, c.clientes.agroSul],
    );
    const cond = await persistente<{ cobrada: boolean; valor: string }>(
      c.pessoas.clienteA,
      c.agA,
      "select * from condicao_da_emergencia($1)",
      [c.clientes.agroSul],
    );
    expect(cond[0]).toMatchObject({ cobrada: true, valor: "750.00" });
    await db.query(
      "update public.emergencias set status = 'atendida' where status = 'aberta'",
    );
    await acionar(
      c.pessoas.clienteA,
      c.agA,
      c.clientes.agroSul,
      "Com contrato cobrando a emergência.",
    );
    const r = await db.query<{ cobrada: boolean; valor: string }>(
      "select cobrada, valor from public.emergencias where status = 'aberta'",
    );
    expect(r.rows[0]).toMatchObject({ cobrada: true, valor: "750.00" });
    // outro cliente não consulta a condição
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select * from condicao_da_emergencia($1)",
        [c.clientes.aurora],
      ),
    );
    // contrato exige valor quando cobra
    await t.isolado(async () => {
      await db.query("savepoint v");
      await expect(
        db.query(
          "update contratos set valor_emergencia = null where emergencia_cobrada",
        ),
      ).rejects.toThrow();
      await db.query("rollback to savepoint v");
    });
  });

  it("não abre outra enquanto houver uma aberta", async () => {
    await recusa(() => acionar(c.pessoas.clienteA, c.agA, c.clientes.agroSul));
  });

  it("recusa motivo curto, empresa sem acesso, equipe e anônimo", async () => {
    await recusa(() =>
      acionar(c.pessoas.clienteA, c.agA, c.clientes.agroSul, "curto"),
    );
    await recusa(() => acionar(c.pessoas.clienteA, c.agA, c.clientes.aurora));
    await recusa(() => acionar(c.pessoas.donoA, c.agA, c.clientes.agroSul));
    await recusa(() => acionar(c.pessoas.designerA, c.agA, c.clientes.agroSul));
    await recusa(() =>
      acionar(c.pessoas.semVinculo, c.agA, c.clientes.agroSul),
    );
  });

  it("leitura: equipe que tria e o cliente da empresa veem; designer, outra agência e outro cliente não", async () => {
    const ver = (p: Parameters<typeof como>[0], ag: string) =>
      como(p, ag, (q) => q("select id from public.emergencias"));
    for (const p of [
      c.pessoas.donoA,
      c.pessoas.gestorA,
      c.pessoas.atendA,
      c.pessoas.clienteA,
    ])
      expect(await ver(p, c.agA)).toHaveLength(2);
    expect(await ver(c.pessoas.designerA, c.agA)).toHaveLength(0);
    expect(await ver(c.pessoas.donoB, c.agB)).toHaveLength(0);
  });

  it("ninguém escreve direto na tabela", async () => {
    await recusa(() =>
      como(c.pessoas.clienteA, c.agA, (q) =>
        q(
          "insert into public.emergencias (agencia_id, cliente_id, motivo) values ($1, $2, 'inventada de dentro do app')",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update public.emergencias set status = 'atendida'"),
      ),
    );
  });

  it("cliente não atende; atendimento atende uma vez e libera nova emergência", async () => {
    const id = (
      await db.query<{ id: string }>(
        "select id from public.emergencias where status = 'aberta' limit 1",
      )
    ).rows[0].id;
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select atender_emergencia($1, null)",
        [id],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select atender_emergencia($1, null)",
        [id],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.donoB,
        c.agB,
        "select atender_emergencia($1, null)",
        [id],
      ),
    );
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select atender_emergencia($1, 'Liguei e resolvi.')",
      [id],
    );
    const { rows } = await db.query(
      "select status, atendida_por, nota from public.emergencias where id = $1",
      [id],
    );
    expect(rows[0]).toMatchObject({
      status: "atendida",
      atendida_por: c.pessoas.atendA.id,
      nota: "Liguei e resolvi.",
    });
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select atender_emergencia($1, null)",
        [id],
      ),
    );
    await acionar(
      c.pessoas.clienteA,
      c.agA,
      c.clientes.agroSul,
      "De novo: o anúncio saiu com preço errado.",
    );
  });

  it("limite de 3 por dia por empresa", async () => {
    // já houve 3 hoje (uma por teste acima): mesmo sem nenhuma aberta, a quarta é recusada
    await db.query(
      "update public.emergencias set status = 'atendida' where status = 'aberta'",
    );
    const { rows } = await db.query<{ n: string }>(
      "select count(*) as n from public.emergencias where criado_em > now() - interval '1 day'",
    );
    expect(Number(rows[0].n)).toBe(3);
    await recusa(() =>
      acionar(
        c.pessoas.clienteA,
        c.agA,
        c.clientes.agroSul,
        "Quarta emergência no mesmo dia.",
      ),
    );
  });
});
