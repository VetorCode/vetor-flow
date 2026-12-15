/**
 * Conta nova pelo Google: o nome vem de full_name; pelo formulário, de nome.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";

const t = bancoDeTeste();
const { db } = t;

beforeAll(() => t.iniciar());
afterAll(() => t.encerrar());

async function criar(meta: Record<string, string>, email: string) {
  const id = randomUUID();
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, email, meta],
  );
  return (await db.query("select nome from pessoas where id = $1", [id]))
    .rows[0].nome as string;
}

describe("nome da conta nova", () => {
  it("formulário: usa `nome`", async () => {
    expect(
      await criar({ nome: "Maria Souza" }, `a.${randomUUID()}@teste.dev`),
    ).toBe("Maria Souza");
  });
  it("Google: usa `full_name` e depois `name`", async () => {
    expect(
      await criar({ full_name: "João Pereira" }, `b.${randomUUID()}@teste.dev`),
    ).toBe("João Pereira");
    expect(
      await criar({ name: "Ana Lima" }, `c.${randomUUID()}@teste.dev`),
    ).toBe("Ana Lima");
  });
  it("sem nenhum nome, usa o começo do e-mail; `nome` vence `full_name`", async () => {
    expect(
      await criar({}, `sem.nome.${randomUUID().slice(0, 4)}@teste.dev`),
    ).toMatch(/^sem\.nome\./);
    expect(
      await criar(
        { nome: "Primeiro", full_name: "Segundo" },
        `d.${randomUUID()}@teste.dev`,
      ),
    ).toBe("Primeiro");
  });
});
