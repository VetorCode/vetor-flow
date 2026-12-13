/**
 * Auditoria de último acesso: dono e gestão veem o último login de quem é da própria agência.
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
  await db.query(
    "update auth.users set last_sign_in_at = '2026-12-10T12:00:00Z' where id = $1",
    [c.pessoas.designerA.id],
  );
});
afterAll(() => t.encerrar());

const ver = (p: Parameters<typeof como>[0], ag: string) =>
  como(p, ag, (q) =>
    q<{ pessoa_id: string; ultimo_acesso: string | null }>(
      "select * from ultimo_acesso_membros()",
    ),
  );
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

describe("último acesso", () => {
  it("dono e gestor veem a equipe e os clientes da própria agência, com a data do último login", async () => {
    for (const p of [c.pessoas.donoA, c.pessoas.gestorA]) {
      const linhas = await ver(p, c.agA);
      const ids = linhas.map((l) => l.pessoa_id);
      expect(ids).toEqual(
        expect.arrayContaining([
          c.pessoas.designerA.id,
          c.pessoas.clienteA.id,
          c.pessoas.donoA.id,
        ]),
      );
      expect(
        linhas.find((l) => l.pessoa_id === c.pessoas.designerA.id)!
          .ultimo_acesso,
      ).not.toBeNull();
      expect(
        linhas.find((l) => l.pessoa_id === c.pessoas.clienteA.id)!
          .ultimo_acesso,
      ).toBeNull();
    }
  });

  it("não aparece ninguém de outra agência", async () => {
    const ids = (await ver(c.pessoas.donoA, c.agA)).map((l) => l.pessoa_id);
    expect(ids).not.toContain(c.pessoas.donoB.id);
  });

  it("atendimento, designer, cliente e anônimo são recusados", async () => {
    for (const p of [c.pessoas.atendA, c.pessoas.designerA, c.pessoas.clienteA])
      await recusa(() => ver(p, c.agA));
    await recusa(() =>
      como(null, null, (q) => q("select * from ultimo_acesso_membros()")),
    );
  });
});
