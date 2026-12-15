/** Aviso ao cliente quando a versão é enviada, e controle do envio por e-mail. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import {
  criarCenario,
  fluxoComEtapaAtendimento,
  type Cenario,
} from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await fluxoComEtapaAtendimento(db, c.agA);
  fPost = (
    await db.query(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).rows[0].id;
  contrato = (
    await db.query(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 40, 'pedir_autorizacao')",
    [c.agA, contrato, fPost],
  );
});
afterAll(() => t.encerrar());

/** Roda como a gestão (claims do token) mesmo no papel de superusuário; devolve ao "sem usuário" no fim. */
async function comoGestor<T>(fn: () => Promise<T>) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub: c.pessoas.gestorA.id,
      email: c.pessoas.gestorA.email,
      role: "authenticated",
      agencia_id: c.agA,
    }),
  ]);
  try {
    return await fn();
  } finally {
    await db.query("select set_config('request.jwt.claims', '', true)");
  }
}

async function versaoInterna() {
  const p = (
    await db.query(
      "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Arte') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await comoGestor(() =>
    db.query("select triar_pedido($1, $2, $3::jsonb)", [
      p,
      contrato,
      JSON.stringify([
        { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
      ]),
    ]),
  );
  const peca = (
    await db.query("select id from pecas where pedido_id = $1", [p])
  ).rows[0].id;
  const v = (
    await db.query(
      "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'arte.png', $3) returning id",
      [
        c.agA,
        peca,
        `${c.agA}/pecas/${c.clientes.agroSul}/${peca}/${randomUUID()}.png`,
      ],
    )
  ).rows[0].id;
  return { peca, versao: v as string };
}

describe("aviso ao cliente e e-mail", () => {
  it("avisa quem aprova pelo cliente quando a versão é enviada, uma vez só", async () => {
    await t.isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_aprovar = true where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      const x = await versaoInterna();
      expect(
        (
          await db.query("select 1 from notificacoes where pessoa_id = $1", [
            c.pessoas.clienteA.id,
          ])
        ).rowCount,
      ).toBe(0);
      await db.query("update versoes set estado = 'enviada' where id = $1", [
        x.versao,
      ]);
      await db.query("update versoes set observacao = 'ok' where id = $1", [
        x.versao,
      ]); // não repete o aviso
      const avisos = await db.query<{
        tipo: string;
        titulo: string;
        peca_id: string;
        email_enviado_em: string | null;
      }>(
        "select tipo, titulo, peca_id, email_enviado_em from notificacoes where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      expect(avisos.rows).toHaveLength(1);
      expect(avisos.rows[0]).toMatchObject({
        tipo: "versao_enviada",
        peca_id: x.peca,
        email_enviado_em: null,
      });
      expect(avisos.rows[0].titulo).toMatch(/^Peça para aprovar:/);
      // o cliente lê o próprio aviso; a equipe e outra agência não leem o dele
      expect(
        await como(c.pessoas.clienteA, c.agA, (q) =>
          q("select 1 from notificacoes"),
        ),
      ).toHaveLength(1);
      expect(
        await como(c.pessoas.atendA, c.agA, (q) =>
          q("select 1 from notificacoes where tipo = 'versao_enviada'"),
        ),
      ).toHaveLength(0);
      expect(
        await como(c.pessoas.donoB, c.agB, (q) =>
          q("select 1 from notificacoes"),
        ),
      ).toHaveLength(0);
    });
  });

  it("quem só acompanha (sem aprovar) não é avisado", async () => {
    await t.isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_aprovar = false where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      const x = await versaoInterna();
      await db.query("update versoes set estado = 'enviada' where id = $1", [
        x.versao,
      ]);
      expect(
        (
          await db.query(
            "select 1 from notificacoes where tipo = 'versao_enviada'",
          )
        ).rowCount,
      ).toBe(0);
    });
  });

  it("a pessoa não escreve no controle de envio nem no aviso", async () => {
    await t.isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_aprovar = true where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      const x = await versaoInterna();
      await db.query("update versoes set estado = 'enviada' where id = $1", [
        x.versao,
      ]);
      await expect(
        t.isolado(() =>
          como(c.pessoas.clienteA, c.agA, (q) =>
            q("update notificacoes set email_enviado_em = now()"),
          ),
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("cada pessoa liga ou desliga os e-mails só para si", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await q(
        "insert into pessoas_dados (pessoa_id, avisos_por_email) values ($1, false)",
        [c.pessoas.designerA.id],
      );
      expect(await q("select avisos_por_email from pessoas_dados")).toEqual([
        { avisos_por_email: false },
      ]);
      await q(
        "update pessoas_dados set avisos_por_email = true where pessoa_id = $1",
        [c.pessoas.designerA.id],
      );
      await expect(
        t.isolado(() =>
          q("insert into pessoas_dados (pessoa_id) values ($1)", [
            c.pessoas.atendA.id,
          ]),
        ),
      ).rejects.toThrow(/row-level security/);
    });
  });

  it("a chave de serviço do envio lê os avisos e marca o envio, mas não enxerga CPF nem telefone", async () => {
    await t.isolado(async () => {
      await db.query("set local role service_role");
      await db.query(
        "select id, pessoa_id, tipo, titulo, texto, pedido_id, peca_id, tarefa_id from notificacoes where email_enviado_em is null and lida_em is null and excluido_em is null",
      );
      await db.query(
        "update notificacoes set email_enviado_em = now() where false",
      );
      await db.query("select id, nome, email from pessoas");
      await db.query("select pessoa_id, avisos_por_email from pessoas_dados");
      await expect(
        t.isolado(() => db.query("select cpf from pessoas_dados")),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() => db.query("select telefone from pessoas")),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() =>
          db.query("update notificacoes set titulo = 'x' where false"),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() => db.query("delete from notificacoes where false")),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
