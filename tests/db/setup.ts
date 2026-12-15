/**
 * Prepara o banco de teste antes dos testes de acesso.
 *
 * - Com Supabase local (`supabase start` ou `supabase db start`) as migrações
 *   já foram aplicadas: nada a fazer.
 * - Num Postgres comum e vazio: aplica a imitação do Supabase e as migrações.
 *
 * Os testes rodam dentro de uma transação desfeita no fim: o banco não fica sujo.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

export const URL_BANCO_TESTE =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export default async function setup() {
  const client = new Client({ connectionString: URL_BANCO_TESTE });
  await client.connect();
  try {
    const { rows } = await client.query<{
      auth: string | null;
      agencias: string | null;
    }>(
      "select to_regnamespace('auth')::text as auth, to_regclass('public.agencias')::text as agencias",
    );
    if (rows[0].agencias) return;

    const raiz = path.resolve(__dirname, "../..");
    if (!rows[0].auth) {
      await client.query(
        readFileSync(path.join(raiz, "tests/db/supabase-shim.sql"), "utf8"),
      );
    }
    const pasta = path.join(raiz, "supabase/migrations");
    for (const arquivo of readdirSync(pasta)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      await client.query(readFileSync(path.join(pasta, arquivo), "utf8"));
    }
  } finally {
    await client.end();
  }
}
