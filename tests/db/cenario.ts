/**
 * Cenário dos testes de acesso: duas agências e pessoas com papéis diferentes.
 *
 *   Agência A (Vetor Digital)              Agência B (Outra Agência)
 *   - donoA       Dono da agência          - donoB   Dono da agência
 *   - gestorA     Gestor
 *   - atendA      Atendimento
 *   - designerA   Designer
 *   - clienteA    Cliente (acesso só ao cliente "Agro Sul")
 *   - freela      Designer na A e na B (vínculo em duas agências), sem nenhum cliente da A
 *                 na equipe: serve de "pessoa sem vínculo com o cliente"
 *   O designerA e o atendA estão na equipe dos dois clientes da A (agroSul e aurora).
 *   - semVinculo  conta sem agência
 */
import { randomUUID } from "node:crypto";
import type { Client } from "pg";

export type Pessoa = { id: string; email: string };

export type Cenario = {
  agA: string;
  agB: string;
  pessoas: Record<
    | "donoA"
    | "gestorA"
    | "atendA"
    | "designerA"
    | "clienteA"
    | "freela"
    | "donoB"
    | "semVinculo",
    Pessoa
  >;
  cargosA: Record<string, string>;
  cargosB: Record<string, string>;
  clientes: { agroSul: string; aurora: string; clienteB: string };
};

async function criarPessoa(db: Client, apelido: string): Promise<Pessoa> {
  const id = randomUUID();
  const email = `${apelido.toLowerCase()}.${id.slice(0, 8)}@teste.vetorflow.dev`;
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, email, { nome: apelido }],
  );
  return { id, email };
}

async function cargos(db: Client, agencia: string) {
  const { rows } = await db.query<{ chave: string; id: string }>(
    "select chave, id from public.cargos where agencia_id = $1",
    [agencia],
  );
  return Object.fromEntries(rows.map((r) => [r.chave, r.id]));
}

async function vincular(
  db: Client,
  agencia: string,
  pessoa: string,
  cargo: string,
) {
  await db.query(
    "insert into public.membros (agencia_id, pessoa_id, cargo_id) values ($1, $2, $3)",
    [agencia, pessoa, cargo],
  );
}

/** Cria o cenário como superusuário (sem RLS). Rode dentro de uma transação. */
export async function criarCenario(db: Client): Promise<Cenario> {
  const sufixo = randomUUID().slice(0, 8);
  const nomes = [
    "donoA",
    "gestorA",
    "atendA",
    "designerA",
    "clienteA",
    "freela",
    "donoB",
    "semVinculo",
  ] as const;
  const pessoas = {} as Cenario["pessoas"];
  for (const n of nomes) pessoas[n] = await criarPessoa(db, n);

  const criar = async (dono: string, nome: string, slug: string) =>
    (
      await db.query<{ id: string }>(
        "select app.criar_agencia_para($1, $2, $3) as id",
        [dono, nome, slug],
      )
    ).rows[0].id;

  const agA = await criar(pessoas.donoA.id, "Vetor Digital", `vetor-${sufixo}`);
  const agB = await criar(pessoas.donoB.id, "Outra Agência", `outra-${sufixo}`);
  const cargosA = await cargos(db, agA);
  const cargosB = await cargos(db, agB);

  await vincular(db, agA, pessoas.gestorA.id, cargosA.gestor);
  await vincular(db, agA, pessoas.atendA.id, cargosA.atendimento);
  await vincular(db, agA, pessoas.designerA.id, cargosA.designer);
  await vincular(db, agA, pessoas.clienteA.id, cargosA.cliente);
  await vincular(db, agA, pessoas.freela.id, cargosA.designer);
  await vincular(db, agB, pessoas.freela.id, cargosB.designer);

  const cliente = async (agencia: string, nome: string) =>
    (
      await db.query<{ id: string }>(
        "insert into public.clientes (agencia_id, nome) values ($1, $2) returning id",
        [agencia, nome],
      )
    ).rows[0].id;

  const clientes = {
    agroSul: await cliente(agA, "Agro Sul Sementes"),
    aurora: await cliente(agA, "Residencial Aurora"),
    clienteB: await cliente(agB, "Cliente da B"),
  };

  // designerA e atendA atendem os dois clientes da agência A; freela não atende nenhum.
  for (const pessoa of [pessoas.designerA, pessoas.atendA]) {
    for (const cli of [clientes.agroSul, clientes.aurora]) {
      await db.query(
        "insert into public.cliente_equipe (agencia_id, cliente_id, pessoa_id) values ($1, $2, $3)",
        [agA, cli, pessoa.id],
      );
    }
  }

  await db.query(
    `insert into public.acessos_cliente (agencia_id, pessoa_id, cliente_id, pode_aprovar)
     values ($1, $2, $3, true)`,
    [agA, pessoas.clienteA.id, clientes.agroSul],
  );

  return { agA, agB, pessoas, cargosA, cargosB, clientes };
}

/**
 * Formatos personalizados com uma etapa "Atendimento" no começo (o padrão novo não tem: a
 * triagem do pedido a substitui). Mantém testes antigos de andamento válidos para agências
 * que montaram o fluxo assim, e as entregas desligadas para testar só o andamento.
 */
export async function fluxoComEtapaAtendimento(db: Client, agencia: string) {
  await db.query(
    "update formato_tarefas set ordem = ordem + 1 where agencia_id = $1 and excluido_em is null",
    [agencia],
  );
  await db.query(
    `insert into formato_tarefas (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, entrega)
     select distinct on (formato_id) agencia_id, formato_id, 1, 'Atendimento',
            (select id from cargos where agencia_id = $1 and chave = 'atendimento'), 1, 'trabalho', false, 'nenhuma'
     from formato_tarefas where agencia_id = $1 and excluido_em is null`,
    [agencia],
  );
  await db.query(
    "update formato_tarefas set entrega = 'nenhuma' where agencia_id = $1",
    [agencia],
  );
}
