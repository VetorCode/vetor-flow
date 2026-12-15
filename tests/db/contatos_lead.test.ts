/** Contatos do lead: só o comercial cria e vê; outra agência e o designer não. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let lead: string;
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
  lead = (
    (await persistente(
      c.pessoas.atendA,
      c.agA,
      "select salvar_lead(null, 'Fazenda Y', null, null, null, 'site', null, null, null, null, null) as id",
    )) as { id: string }[]
  )[0].id;
});
afterAll(() => t.encerrar());

describe("contatos do lead", () => {
  it("o comercial adiciona e vê; o designer e a outra agência não", async () => {
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select adicionar_pessoa_lead($1, 'Marta Souza', 'Financeiro', 'marta@x.com', '6499')",
      [lead],
    );
    expect(
      await como(c.pessoas.atendA, c.agA, (q) =>
        q("select nome from public.lead_pessoas"),
      ),
    ).toHaveLength(1);
    expect(
      await como(c.pessoas.designerA, c.agA, (q) =>
        q("select nome from public.lead_pessoas"),
      ),
    ).toHaveLength(0);
    expect(
      await como(c.pessoas.donoB, c.agB, (q) =>
        q("select nome from public.lead_pessoas"),
      ),
    ).toHaveLength(0);
  });
  it("recusa: designer cria, nome curto, lead que não existe", async () => {
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select adicionar_pessoa_lead($1, 'Fulano', null, null, null)",
        [lead],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select adicionar_pessoa_lead($1, 'x', null, null, null)",
        [lead],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select adicionar_pessoa_lead(gen_random_uuid(), 'Fulano', null, null, null)",
      ),
    );
  });
  it("remove o contato (exclusão lógica); designer não remove", async () => {
    const id = (await db.query("select id from lead_pessoas limit 1")).rows[0]
      .id;
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select remover_pessoa_lead($1)",
        [id],
      ),
    );
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select remover_pessoa_lead($1)",
      [id],
    );
    expect(
      await como(c.pessoas.atendA, c.agA, (q) =>
        q("select nome from public.lead_pessoas"),
      ),
    ).toHaveLength(0);
  });
});
