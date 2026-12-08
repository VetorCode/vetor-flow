/** Mais de um cargo por pessoa: soma de permissões, etapas de todos os cargos e regras do cargo extra. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const membroDe = async (pessoaId: string) =>
  (
    await db.query<{ id: string }>(
      "select id from membros where pessoa_id = $1 and agencia_id = $2",
      [pessoaId, c.agA],
    )
  ).rows[0].id;

/** O designerA ganha o cargo extra de Atendimento (feito pela gestão). */
async function darAtendimentoAoDesigner() {
  const membro = await membroDe(c.pessoas.designerA.id);
  await db.query(
    "insert into membros_cargos (agencia_id, membro_id, cargo_id) values ($1, $2, $3)",
    [c.agA, membro, c.cargosA.atendimento],
  );
  return membro;
}

describe("vários cargos", () => {
  it("soma as permissões dos cargos e mantém o principal como identidade", async () => {
    await t.isolado(async () => {
      await db.query("select 1");
      expect(
        await como(c.pessoas.designerA, c.agA, (q) =>
          q("select app.posso('pedidos.criar') as p"),
        ),
      ).toEqual([{ p: false }]);
      await darAtendimentoAoDesigner();
      const r = await como(c.pessoas.designerA, c.agA, (q) =>
        q<{ p: boolean; s: boolean; chave: string }>(
          "select app.posso('pedidos.criar') as p, app.sou_equipe() as s, (select chave from app.membro_atual()) as chave",
        ),
      );
      expect(r).toEqual([{ p: true, s: true, chave: "designer" }]);
    });
  });

  it("a pessoa lê os próprios cargos extras; quem não é da equipe não lê os dos outros", async () => {
    await t.isolado(async () => {
      await darAtendimentoAoDesigner();
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from membros_cargos",
        ),
      ).toBe(1);
      expect(
        await contar(c.pessoas.atendA, c.agA, "select 1 from membros_cargos"),
      ).toBe(1); // equipe vê
      expect(
        await contar(c.pessoas.clienteA, c.agA, "select 1 from membros_cargos"),
      ).toBe(0);
      expect(
        await contar(c.pessoas.donoB, c.agB, "select 1 from membros_cargos"),
      ).toBe(0);
      // o cargo extra fica legível para a própria pessoa (a tela de sessão precisa do nome)
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from cargos where id = $1",
          [c.cargosA.atendimento],
        ),
      ).toBe(1);
    });
  });

  it("o cargo extra vale para as etapas: responsável padrão e quem pode agir", async () => {
    await t.isolado(async () => {
      const membro = await darAtendimentoAoDesigner();
      // sem o extra só o atendA atenderia a etapa de atendimento; agora há dois candidatos (sem padrão)
      const r = await db.query<{ a: boolean; b: boolean; n: string }>(
        `select app.membro_tem_cargo($1, $2) as a, app.membro_tem_cargo($1, $3) as b,
                (select count(*)::text from app.candidatos_da_etapa($4, $2)) as n`,
        [membro, c.cargosA.atendimento, c.cargosA.redator, c.clientes.agroSul],
      );
      expect(r.rows[0]).toEqual({ a: true, b: false, n: "2" });
    });
  });

  it("só quem gerencia membros concede; não vale dono, outro tipo, repetir o principal ou o próprio vínculo", async () => {
    await t.isolado(async () => {
      const membro = await membroDe(c.pessoas.designerA.id);
      const dar =
        (cargo: string) =>
        (
          q: <T extends Record<string, unknown>>(
            s: string,
            p?: unknown[],
          ) => Promise<T[]>,
        ) =>
          q(
            "insert into membros_cargos (agencia_id, membro_id, cargo_id) values ($1, $2, $3)",
            [c.agA, membro, cargo],
          );
      await expect(
        t.isolado(() => como(c.pessoas.atendA, c.agA, dar(c.cargosA.redator))),
      ).rejects.toThrow(/row-level security/);
      await expect(
        t.isolado(() =>
          como(c.pessoas.designerA, c.agA, dar(c.cargosA.redator)),
        ),
      ).rejects.toThrow(/row-level security|próprio vínculo/);
      await expect(
        t.isolado(() => como(c.pessoas.donoA, c.agA, dar(c.cargosA.dono))),
      ).rejects.toThrow(/Dono da agência não pode ser extra/);
      await expect(
        t.isolado(() => como(c.pessoas.donoA, c.agA, dar(c.cargosA.cliente))),
      ).rejects.toThrow(/mesmo tipo/);
      await expect(
        t.isolado(() => como(c.pessoas.donoA, c.agA, dar(c.cargosA.designer))),
      ).rejects.toThrow(/já é o cargo principal/);
      // ninguém concede a si mesmo, nem o dono
      const meu = await membroDe(c.pessoas.donoA.id);
      await expect(
        t.isolado(() =>
          como(c.pessoas.donoA, c.agA, (q) =>
            q(
              "insert into membros_cargos (agencia_id, membro_id, cargo_id) values ($1, $2, $3)",
              [c.agA, meu, c.cargosA.redator],
            ),
          ),
        ),
      ).rejects.toThrow(/próprio vínculo/);
    });
  });

  it("remover o extra devolve só as permissões do principal; trocar o principal limpa o repetido", async () => {
    await t.isolado(async () => {
      const membro = await darAtendimentoAoDesigner();
      // a remoção e a conferência acontecem na mesma transação (o `como` desfaz no fim)
      await db.query(
        "update membros_cargos set excluido_em = now() where membro_id = $1",
        [membro],
      );
      expect(
        await como(c.pessoas.designerA, c.agA, (q) =>
          q("select app.posso('pedidos.criar') as p"),
        ),
      ).toEqual([{ p: false }]);
    });
    await t.isolado(async () => {
      const membro = await darAtendimentoAoDesigner();
      // o designer vira Atendimento: o extra de Atendimento deixa de existir
      await como(c.pessoas.donoA, c.agA, async (q) => {
        await q("update membros set cargo_id = $1 where id = $2", [
          c.cargosA.atendimento,
          membro,
        ]);
        expect(
          await q(
            "select 1 from membros_cargos where membro_id = $1 and excluido_em is null",
            [membro],
          ),
        ).toHaveLength(0);
      });
    });
  });
});
