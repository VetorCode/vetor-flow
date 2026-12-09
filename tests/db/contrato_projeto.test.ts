/** Contrato de projeto: entregáveis com prazo e o botão "Cliente atrasou". */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let projeto: string;
let recorrente: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  projeto = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, tipo, vigencia_inicio, vigencia_fim) values ($1, $2, 'Estratégia', 'ativo', 'projeto', '2027-01-04', '2027-04-04') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  recorrente = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Recorrência', 'ativo', '2027-01-04') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await db.query(
    "insert into contrato_entregaveis (agencia_id, contrato_id, titulo, prazo, estado) values ($1, $2, 'Diagnóstico', '2027-01-20', 'pendente'), ($1, $2, 'Pesquisa', '2027-02-10', 'pendente'), ($1, $2, 'Kickoff', '2027-01-05', 'entregue')",
    [c.agA, projeto],
  );
});
afterAll(() => t.encerrar());

describe("contrato de projeto", () => {
  it("o contrato nasce recorrente e o tipo projeto fica guardado", async () => {
    const r = await db.query(
      "select id, tipo from contratos where agencia_id = $1 order by tipo",
      [c.agA],
    );
    expect(r.rows.map((x) => x.tipo)).toEqual(["projeto", "recorrente"]);
  });

  it("cliente atrasou: empurra só os pendentes e o fim da vigência, e deixa o histórico", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const r = await q<{ cliente_atrasou: number }>(
        "select cliente_atrasou($1, 7, 'Material não enviado')",
        [projeto],
      );
      expect(r[0].cliente_atrasou).toBe(2);
      const prazos = await q<{ titulo: string; prazo: string }>(
        "select titulo, to_char(prazo, 'YYYY-MM-DD') as prazo from contrato_entregaveis where contrato_id = $1 order by titulo",
        [projeto],
      );
      expect(prazos).toEqual([
        { titulo: "Diagnóstico", prazo: "2027-01-27" },
        { titulo: "Kickoff", prazo: "2027-01-05" },
        { titulo: "Pesquisa", prazo: "2027-02-17" },
      ]);
      const [fim] = await q<{ fim: string }>(
        "select to_char(vigencia_fim, 'YYYY-MM-DD') as fim from contratos where id = $1",
        [projeto],
      );
      expect(fim.fim).toBe("2027-04-11");
      const atrasos = await q<{ dias: number; motivo: string }>(
        "select dias, motivo from contrato_atrasos where contrato_id = $1",
        [projeto],
      );
      expect(atrasos).toEqual([{ dias: 7, motivo: "Material não enviado" }]);
    });
  });

  it("recusa contrato recorrente, dias inválidos e motivo vazio", async () => {
    for (const [contrato, dias, motivo, erro] of [
      [recorrente, 5, "Sem material", /projeto/],
      [projeto, 0, "Sem material", /1 a 365/],
      [projeto, 5, " ", /motivo/],
    ] as const) {
      await t.isolado(async () => {
        await como(c.pessoas.gestorA, c.agA, async (q) => {
          await expect(
            q("select cliente_atrasou($1, $2, $3)", [contrato, dias, motivo]),
          ).rejects.toThrow(erro);
        });
      });
    }
  });

  it("quem não edita contratos, outra agência e o portal não registram nem veem", async () => {
    await t.isolado(async () => {
      await como(c.pessoas.designerA, c.agA, async (q) => {
        await expect(
          q("select cliente_atrasou($1, 3, 'Teste')", [projeto]),
        ).rejects.toThrow();
      });
    });
    const outra = await como(c.pessoas.donoB, c.agB, async (q) =>
      q("select id from contrato_entregaveis"),
    );
    expect(outra).toHaveLength(0);
    const designer = await como(c.pessoas.designerA, c.agA, async (q) =>
      q("select id from contrato_atrasos"),
    );
    expect(designer).toHaveLength(0);
  });
});
