/**
 * Ajudante dos testes de banco: um cliente, uma transação desfeita no fim e a
 * função `como`, que roda consultas como um usuário de verdade (papel
 * authenticated + claims do token), cada uma num savepoint próprio.
 */
import { Client } from "pg";
import type { Pessoa } from "./cenario";
import { URL_BANCO_TESTE } from "./setup";

export type Consulta = <
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  sql: string,
  params?: unknown[],
) => Promise<T[]>;

export function bancoDeTeste() {
  const db = new Client({ connectionString: URL_BANCO_TESTE });
  let n = 0;

  async function como<T>(
    pessoa: Pessoa | null,
    agencia: string | null,
    fn: (q: Consulta) => Promise<T>,
  ) {
    const sp = `sp_${++n}`;
    await db.query(`savepoint ${sp}`);
    try {
      const claims = pessoa
        ? {
            sub: pessoa.id,
            email: pessoa.email,
            role: "authenticated",
            ...(agencia ? { agencia_id: agencia } : {}),
          }
        : { role: "anon" };
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(claims),
      ]);
      await db.query(`set local role ${pessoa ? "authenticated" : "anon"}`);
      const q: Consulta = async (sql, params) =>
        (await db.query(sql, params)).rows;
      return await fn(q);
    } finally {
      await db.query(`rollback to savepoint ${sp}`);
    }
  }

  const contar = (
    pessoa: Pessoa | null,
    agencia: string | null,
    sql: string,
    params?: unknown[],
  ) => como(pessoa, agencia, async (q) => (await q(sql, params)).length);

  /** Como `como`, mas MANTÉM o efeito dentro da transação do teste (para encadear passos). */
  async function persistente<T = Record<string, unknown>>(
    pessoa: Pessoa,
    agencia: string,
    sql: string,
    params: unknown[] = [],
  ) {
    const sp = `pers_${++n}`;
    await db.query(`savepoint ${sp}`);
    try {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: pessoa.id,
          email: pessoa.email,
          role: "authenticated",
          agencia_id: agencia,
        }),
      ]);
      await db.query("set local role authenticated");
      const r = (await db.query(sql, params)).rows as T[];
      await db.query("reset role");
      await db.query(`release savepoint ${sp}`);
      return r;
    } catch (e) {
      await db.query(`rollback to savepoint ${sp}`);
      await db.query("reset role");
      throw e;
    }
  }

  /** Roda como superusuário e desfaz no fim (para preparar casos especiais). */
  async function isolado<T>(fn: () => Promise<T>) {
    const sp = `iso_${++n}`;
    await db.query(`savepoint ${sp}`);
    try {
      return await fn();
    } finally {
      await db.query(`rollback to savepoint ${sp}`);
    }
  }

  return {
    db,
    como,
    contar,
    isolado,
    persistente,
    iniciar: async () => {
      await db.connect();
      await db.query("begin");
    },
    encerrar: async () => {
      await db.query("rollback");
      await db.end();
    },
  };
}
