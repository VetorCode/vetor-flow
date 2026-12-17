/** Perfil: o CPF só a própria pessoa vê; WhatsApp e foto têm formato; fotos só da própria pasta ou da equipe. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;
const CPF = "52998224725"; // válido
const OUTRO_CPF = "11144477735"; // válido

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

describe("perfil da pessoa", () => {
  it("valida o CPF no banco", async () => {
    const r = await db.query(
      "select app.cpf_valido($1) a, app.cpf_valido($2) b, app.cpf_valido('11111111111') c, app.cpf_valido('1234') d, app.cpf_valido(null) e",
      [CPF, "52998224724"],
    );
    expect(r.rows[0]).toEqual({
      a: true,
      b: false,
      c: false,
      d: false,
      e: false,
    });
  });

  it("cada um guarda e lê o próprio CPF; ninguém mais enxerga", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await q(
        "insert into pessoas_dados (pessoa_id, cpf, perfil_completo_em) values ($1, $2, now())",
        [c.pessoas.designerA.id, CPF],
      );
      expect(await q("select cpf from pessoas_dados")).toEqual([{ cpf: CPF }]);
      await q("update pessoas_dados set cpf = $1 where pessoa_id = $2", [
        OUTRO_CPF,
        c.pessoas.designerA.id,
      ]);
    });
    await t.isolado(async () => {
      await db.query(
        "insert into pessoas_dados (pessoa_id, cpf) values ($1, $2)",
        [c.pessoas.designerA.id, CPF],
      );
      expect(
        await contar(c.pessoas.donoA, c.agA, "select 1 from pessoas_dados"),
      ).toBe(0); // nem a gestão
      expect(
        await contar(c.pessoas.donoB, c.agB, "select 1 from pessoas_dados"),
      ).toBe(0);
      expect(
        await contar(c.pessoas.designerA, c.agA, "select 1 from pessoas_dados"),
      ).toBe(1);
    });
  });

  it("recusa CPF inválido, repetido e gravação em nome de outra pessoa", async () => {
    await t.isolado(async () => {
      await db.query(
        "insert into pessoas_dados (pessoa_id, cpf) values ($1, $2)",
        [c.pessoas.atendA.id, CPF],
      );
      await como(c.pessoas.designerA, c.agA, async (q) => {
        await expect(
          t.isolado(() =>
            q(
              "insert into pessoas_dados (pessoa_id, cpf) values ($1, '12345678900')",
              [c.pessoas.designerA.id],
            ),
          ),
        ).rejects.toThrow(/cpf_check/);
        await expect(
          t.isolado(() =>
            q("insert into pessoas_dados (pessoa_id, cpf) values ($1, $2)", [
              c.pessoas.designerA.id,
              CPF,
            ]),
          ),
        ).rejects.toThrow(/duplicate|unique/);
        await expect(
          t.isolado(() =>
            q("insert into pessoas_dados (pessoa_id, cpf) values ($1, $2)", [
              c.pessoas.gestorA.id,
              OUTRO_CPF,
            ]),
          ),
        ).rejects.toThrow(/row-level security/);
      });
    });
  });

  it("WhatsApp só com dígitos e a foto só da própria pasta", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      const eu = c.pessoas.designerA.id;
      await q(
        "update pessoas set nome = 'Dê Signer', telefone = '5562999998888', avatar_url = $1 where id = $2",
        [`${eu}/foto.png`, eu],
      );
      await expect(
        t.isolado(() =>
          q("update pessoas set telefone = '(62) 99999-8888' where id = $1", [
            eu,
          ]),
        ),
      ).rejects.toThrow(/pessoas_telefone_formato/);
      await expect(
        t.isolado(() =>
          q("update pessoas set avatar_url = $1 where id = $2", [
            `${c.pessoas.donoA.id}/foto.png`,
            eu,
          ]),
        ),
      ).rejects.toThrow(/pessoas_avatar_da_pessoa/);
    });
  });

  it("o colaborador grava a foto da assinatura na própria pasta e a foto continua privada no Storage", async () => {
    const id = randomUUID();
    const pessoa = c.pessoas.clienteA;
    const caminho = `${pessoa.id}/assinaturas/${id}.png`;
    const salvar = (nome: string) =>
      t.persistente(
        pessoa,
        c.agA,
        "insert into storage.objects (bucket_id, name) values ('avatares', $1) returning name",
        [nome],
      );

    await t.isolado(async () => {
      await expect(salvar(caminho)).resolves.toEqual([{ name: caminho }]);
      await expect(
        salvar(`${c.pessoas.donoB.id}/assinaturas/${id}.png`),
      ).rejects.toThrow(/row-level security/);
      const consultar =
        "select 1 from storage.objects where bucket_id = 'avatares' and name = $1";
      expect(await contar(pessoa, c.agA, consultar, [caminho])).toBe(1);
      // sem login: ou o banco recusa (permission denied) ou a regra de linha não mostra nada (Supabase local do CI)
      const anonimo = await contar(null, null, consultar, [caminho]).catch(
        (e: Error) => {
          expect(String(e.message)).toMatch(/permission denied/);
          return 0;
        },
      );
      expect(anonimo).toBe(0);
    });
  });

  it("fotos: cada um envia na própria pasta; a equipe vê as da equipe, o cliente não", async () => {
    const eu = c.pessoas.designerA.id;
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await q(
        "insert into storage.objects (bucket_id, name) values ('avatares', $1)",
        [`${eu}/a.png`],
      );
      await expect(
        t.isolado(() =>
          q(
            "insert into storage.objects (bucket_id, name) values ('avatares', $1)",
            [`${c.pessoas.donoA.id}/a.png`],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });
    await t.isolado(async () => {
      await db.query(
        "insert into storage.objects (bucket_id, name) values ('avatares', $1), ('avatares', $2)",
        [`${eu}/a.png`, `${c.pessoas.donoB.id}/b.png`],
      );
      expect(
        await contar(
          c.pessoas.atendA,
          c.agA,
          "select 1 from storage.objects where bucket_id = 'avatares'",
        ),
      ).toBe(1); // colega da equipe, não a outra agência
      expect(
        await contar(
          c.pessoas.clienteA,
          c.agA,
          "select 1 from storage.objects where bucket_id = 'avatares'",
        ),
      ).toBe(0);
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from storage.objects where bucket_id = 'avatares'",
        ),
      ).toBe(1);
    });
  });
});
