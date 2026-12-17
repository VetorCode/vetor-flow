/**
 * Equipe: gestor direto (organograma) e presença online / off-line.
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

const gestor = (p: Parameters<typeof como>[0], m: string, g: string | null) =>
  como(p, c.agA, (q) => q("select definir_gestor($1, $2)", [m, g]));
const gestorDe = async (m: string) =>
  (
    await db.query<{ gestor_id: string | null }>(
      "select gestor_id from public.membros where id = $1",
      [m],
    )
  ).rows[0].gestor_id;

describe("gestor direto", () => {
  it("dono define o gestor e depois remove", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.donoA,
        c.agA,
        "select definir_gestor($1, $2)",
        [membro.designerA, membro.gestorA],
      );
      expect(await gestorDe(membro.designerA)).toBe(membro.gestorA);
      await t.persistente(
        c.pessoas.donoA,
        c.agA,
        "select definir_gestor($1, null)",
        [membro.designerA],
      );
      expect(await gestorDe(membro.designerA)).toBeNull();
    });
  });

  it("recusa ciclo e gestor de si mesmo", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.donoA,
        c.agA,
        "select definir_gestor($1, $2)",
        [membro.atendA, membro.gestorA],
      );
      await expect(
        gestor(c.pessoas.donoA, membro.gestorA, membro.atendA),
      ).rejects.toThrow(/ciclo/);
      await expect(
        gestor(c.pessoas.donoA, membro.atendA, membro.atendA),
      ).rejects.toThrow();
    });
  });

  it("recusa cliente como gestor, pessoa de outra agência e quem não gerencia membros", async () => {
    await expect(
      gestor(c.pessoas.donoA, membro.designerA, membro.clienteA),
    ).rejects.toThrow();
    await expect(
      gestor(c.pessoas.donoA, membro.designerA, membro.donoB),
    ).rejects.toThrow();
    for (const p of [c.pessoas.atendA, c.pessoas.designerA, c.pessoas.clienteA])
      await expect(
        gestor(p, membro.designerA, membro.gestorA),
      ).rejects.toThrow();
  });

  it("quem sai da equipe deixa de ser gestor de alguém", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.donoA,
        c.agA,
        "select definir_gestor($1, $2)",
        [membro.designerA, membro.atendA],
      );
      await db.query("update public.membros set ativo = false where id = $1", [
        membro.atendA,
      ]);
      expect(await gestorDe(membro.designerA)).toBeNull();
    });
  });
});

describe("leitura do gestor", () => {
  it("a equipe lê o gestor_id pela API; o cliente do portal não vê a equipe", async () => {
    const ler = (p: Parameters<typeof como>[0]) =>
      como(p, c.agA, (q) =>
        q(
          "select id, pessoa_id, cargo_id, gestor_id from public.membros where agencia_id = $1",
          [c.agA],
        ),
      );
    expect((await ler(c.pessoas.designerA)).length).toBeGreaterThan(1);
    expect((await ler(c.pessoas.clienteA)).length).toBe(1);
  });
});

describe("presença", () => {
  const presenca = (p: Parameters<typeof como>[0]) =>
    como(p, c.agA, (q) =>
      q<{ pessoa_id: string; online: boolean; visto_em: string | null }>(
        "select * from presenca_da_equipe()",
      ),
    );

  it("quem avisou agora está online para a equipe; quem nunca avisou está off-line", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.designerA,
        c.agA,
        "select registrar_presenca()",
      );
      const linhas = await presenca(c.pessoas.atendA);
      expect(
        linhas.find((l) => l.pessoa_id === c.pessoas.designerA.id)?.online,
      ).toBe(true);
      expect(
        linhas.find((l) => l.pessoa_id === c.pessoas.donoA.id)?.online,
      ).toBe(false);
    });
  });

  it("passou de 3 minutos sem avisar: off-line, mas com o horário da última vez", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.designerA,
        c.agA,
        "select registrar_presenca()",
      );
      await db.query(
        "update public.presencas set visto_em = now() - interval '10 minutes' where pessoa_id = $1",
        [c.pessoas.designerA.id],
      );
      const l = (await presenca(c.pessoas.atendA)).find(
        (x) => x.pessoa_id === c.pessoas.designerA.id,
      )!;
      expect(l.online).toBe(false);
      expect(l.visto_em).not.toBeNull();
    });
  });

  it("quem escolhe aparecer como off-line some para os outros, mas se vê como está", async () => {
    await t.isolado(async () => {
      await t.persistente(
        c.pessoas.designerA,
        c.agA,
        "select registrar_presenca()",
      );
      await t.persistente(
        c.pessoas.designerA,
        c.agA,
        "select definir_aparecer_online(false)",
      );
      const dosOutros = (await presenca(c.pessoas.atendA)).find(
        (x) => x.pessoa_id === c.pessoas.designerA.id,
      )!;
      expect(dosOutros.online).toBe(false);
      expect(dosOutros.visto_em).toBeNull();
      const propria = (await presenca(c.pessoas.designerA)).find(
        (x) => x.pessoa_id === c.pessoas.designerA.id,
      )!;
      expect(propria.online).toBe(true);
      const meu = await como(c.pessoas.designerA, c.agA, (q) =>
        q<{ meu_aparecer_online: boolean }>("select meu_aparecer_online()"),
      );
      expect(meu[0].meu_aparecer_online).toBe(false);
    });
  });

  it("cliente do portal e anônimo não veem a presença da equipe; a tabela é fechada", async () => {
    await expect(presenca(c.pessoas.clienteA)).rejects.toThrow();
    await expect(
      como(null, null, (q) => q("select * from presenca_da_equipe()")),
    ).rejects.toThrow();
    await expect(
      como(c.pessoas.donoA, c.agA, (q) => q("select * from public.presencas")),
    ).rejects.toThrow(/permission denied/);
  });

  it("não aparece ninguém de outra agência", async () => {
    const ids = (await presenca(c.pessoas.donoA)).map((l) => l.pessoa_id);
    expect(ids).not.toContain(c.pessoas.donoB.id);
  });
});
