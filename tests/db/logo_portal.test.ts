/** O servidor (service_role) lê só as colunas da logo da agência, para o portal do cliente. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario } from "./cenario";

const t = bancoDeTeste();
const { db } = t;

beforeAll(async () => {
  await t.iniciar();
  await criarCenario(db);
});
afterAll(() => t.encerrar());

describe("logo da agência no portal", () => {
  it("o servidor lê as colunas da logo", async () => {
    await db.query("savepoint srv");
    try {
      await db.query("set local role service_role");
      await db.query(
        "select slot, caminho, tipo_mime, agencia_id, cliente_id, excluido_em from public.marca_arquivos limit 1",
      );
    } finally {
      await db.query("reset role");
      await db.query("release savepoint srv");
    }
  });
});
