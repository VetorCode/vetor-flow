/**
 * Excluir usuário desativado: só o dono, só quem já foi desativado, nunca dono nem a si mesmo.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
const membro: Record<string, string> = {};

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const { rows } = await db.query<{ id: string; pessoa_id: string }>(
    "select id, pessoa_id from public.membros where agencia_id = $1",
    [c.agA],
  );
  for (const [apelido, p] of Object.entries(c.pessoas))
    membro[apelido] = rows.find((r) => r.pessoa_id === p.id)?.id ?? "";
});
afterAll(() => t.encerrar());

const desativar = (id: string) =>
  db.query("update public.membros set ativo = false where id = $1", [id]);
const excluir = (p: Parameters<typeof como>[0], id: string) =>
  como(p, c.agA, (q) => q("select excluir_membro($1)", [id]));

describe("excluir_membro", () => {
  it("o dono exclui quem está desativado; some da lista e sai da equipe dos clientes", async () => {
    await t.isolado(async () => {
      await desativar(membro.designerA);
      await t.persistente(c.pessoas.donoA, c.agA, "select excluir_membro($1)", [
        membro.designerA,
      ]);
      const m = (
        await db.query<{ excluido_em: string | null }>(
          "select excluido_em from public.membros where id = $1",
          [membro.designerA],
        )
      ).rows[0];
      expect(m.excluido_em).not.toBeNull();
      const eq = await db.query(
        "select 1 from public.cliente_equipe where pessoa_id = $1 and excluido_em is null",
        [c.pessoas.designerA.id],
      );
      expect(eq.rows).toHaveLength(0);
    });
  });

  it("não exclui quem ainda está ativo", async () => {
    await t.isolado(async () => {
      await expect(excluir(c.pessoas.donoA, membro.designerA)).rejects.toThrow(
        /Desative o usuário antes/,
      );
    });
  });

  it("só o dono exclui: gestão e outras agências não", async () => {
    await t.isolado(async () => {
      await desativar(membro.designerA);
      await expect(
        excluir(c.pessoas.gestorA, membro.designerA),
      ).rejects.toThrow(/Só o dono/);
      await expect(
        como(c.pessoas.donoB, c.agB, (q) =>
          q("select excluir_membro($1)", [membro.designerA]),
        ),
      ).rejects.toThrow(/não encontrado/);
    });
  });

  it("nunca exclui dono nem o próprio acesso", async () => {
    await t.isolado(async () => {
      await expect(excluir(c.pessoas.donoA, membro.donoA)).rejects.toThrow(
        /próprio acesso/,
      );
    });
  });
});
