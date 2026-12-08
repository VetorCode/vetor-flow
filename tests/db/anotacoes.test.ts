/**
 * Comentários em cima da arte: a equipe do cliente comenta qualquer versão em uso; o contato do
 * cliente só a versão enviada a ele; só a equipe resolve; quem escreveu (ou a gestão) remove.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import {
  criarCenario,
  fluxoComEtapaAtendimento,
  type Cenario,
  type Pessoa,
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

const eu = (p: Pessoa) =>
  db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub: p.id,
      email: p.email,
      role: "authenticated",
      agencia_id: c.agA,
    }),
  ]);

/** Uma peça com uma versão interna enviada pela gestão. */
async function umaArte(q: Consulta) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Arte') returning id",
    [c.agA, c.clientes.agroSul],
  );
  await q("select triar_pedido($1, $2, $3::jsonb)", [
    p.id,
    contrato,
    JSON.stringify([
      { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
    ]),
  ]);
  const [peca] = await q<{ id: string }>(
    "select id from pecas where pedido_id = $1",
    [p.id],
  );
  // sem etapa de arquivo no formato (entregas desligadas), a versão pode ser enviada a qualquer momento
  const [v] = await q<{ id: string }>(
    "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'arte.png', $3) returning id",
    [
      c.agA,
      peca.id,
      `${c.agA}/pecas/${c.clientes.agroSul}/${peca.id}/${randomUUID()}.png`,
    ],
  );
  return { peca: peca.id, versao: v.id };
}
/** Marca a versão como enviada ao cliente (o que a aprovação interna faz). */
async function enviarAoCliente(q: Consulta, versao: string) {
  await db.query("reset role");
  await q("update versoes set estado = 'enviada' where id = $1", [versao]);
  await db.query("set local role authenticated");
}
const pin = (
  q: Consulta,
  versao: string,
  texto = "Aumentar o logo",
  x = 40,
  y = 25.5,
) =>
  q<{ id: string }>(
    "insert into anotacoes (agencia_id, versao_id, x, y, texto) values ($1, $2, $3, $4, $5) returning id",
    [c.agA, versao, x, y, texto],
  );

describe("anotações na arte", () => {
  it("a equipe do cliente comenta a versão interna; o cliente e quem é de fora não veem", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaArte(q);
      await eu(c.pessoas.atendA);
      const [a] = await pin(q, x.versao, "  Aumentar o logo  ");
      const [r] = await q<{
        texto: string;
        origem: string;
        peca_id: string;
        cliente_id: string;
        criado_por: string;
      }>(
        "select texto, origem, peca_id, cliente_id, criado_por from anotacoes where id = $1",
        [a.id],
      );
      expect(r).toEqual({
        texto: "Aumentar o logo",
        origem: "equipe",
        peca_id: x.peca,
        cliente_id: c.clientes.agroSul,
        criado_por: c.pessoas.atendA.id,
      });
      await eu(c.pessoas.designerA);
      expect(
        await q("select 1 from anotacoes where versao_id = $1", [x.versao]),
      ).toHaveLength(1);
      await eu(c.pessoas.clienteA); // a versão ainda é interna
      expect(
        await q("select 1 from anotacoes where versao_id = $1", [x.versao]),
      ).toHaveLength(0);
      await expect(t.isolado(() => pin(q, x.versao))).rejects.toThrow(
        /row-level security|enviada para você/,
      );
      await eu(c.pessoas.freela); // designer fora da equipe do cliente
      expect(await q("select 1 from anotacoes")).toHaveLength(0);
      await expect(t.isolado(() => pin(q, x.versao))).rejects.toThrow(
        /row-level security|não encontrada/,
      );
    });
  });

  it("o cliente comenta só a versão enviada a ele, e só se o acesso permitir comentar", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaArte(q);
      await enviarAoCliente(q, x.versao);
      await eu(c.pessoas.clienteA);
      const [a] = await pin(q, x.versao, "Trocar a foto", 10, 90);
      const [r] = await q<{ origem: string }>(
        "select origem from anotacoes where id = $1",
        [a.id],
      );
      expect(r.origem).toBe("cliente");
      // a equipe enxerga o comentário do cliente
      await eu(c.pessoas.designerA);
      expect(
        await q("select 1 from anotacoes where id = $1", [a.id]),
      ).toHaveLength(1);
      // sem permissão de comentar, o cliente vê mas não escreve
      await db.query("reset role");
      await q(
        "update acessos_cliente set pode_comentar = false where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      await db.query("set local role authenticated");
      await eu(c.pessoas.clienteA);
      expect(
        await q("select 1 from anotacoes where id = $1", [a.id]),
      ).toHaveLength(1);
      await expect(t.isolado(() => pin(q, x.versao))).rejects.toThrow(
        /row-level security/,
      );
    });
  });

  it("valida as coordenadas, o texto e a versão substituída", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaArte(q);
      await expect(
        t.isolado(() => pin(q, x.versao, "oi", 101, 10)),
      ).rejects.toThrow(/anotacoes_x_check/);
      await expect(
        t.isolado(() => pin(q, x.versao, "oi", 10, -1)),
      ).rejects.toThrow(/anotacoes_y_check/);
      await expect(t.isolado(() => pin(q, x.versao, "   "))).rejects.toThrow(
        /anotacoes_texto_check/,
      );
      await pin(q, x.versao, "no limite", 0, 100);
      // uma versão nova substitui a interna anterior: não se comenta a substituída
      await q(
        "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'v2.png', $3)",
        [
          c.agA,
          x.peca,
          `${c.agA}/pecas/${c.clientes.agroSul}/${x.peca}/${randomUUID()}.png`,
        ],
      );
      await expect(t.isolado(() => pin(q, x.versao))).rejects.toThrow(
        /foi substituída/,
      );
    });
  });

  it("só a equipe resolve; quem escreveu ou a gestão remove; o texto não se edita", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaArte(q);
      await enviarAoCliente(q, x.versao);
      await eu(c.pessoas.clienteA);
      const [doCliente] = await pin(q, x.versao, "Do cliente");
      await expect(
        t.isolado(() =>
          q("update anotacoes set resolvida_em = now() where id = $1", [
            doCliente.id,
          ]),
        ),
      ).rejects.toThrow(/Só a equipe/);
      await eu(c.pessoas.designerA);
      const [doDesigner] = await pin(q, x.versao, "Do designer");
      await q("update anotacoes set resolvida_em = now() where id = $1", [
        doCliente.id,
      ]);
      const [r] = await q<{ resolvida_por: string }>(
        "select resolvida_por from anotacoes where id = $1",
        [doCliente.id],
      );
      expect(r.resolvida_por).toBe(c.pessoas.designerA.id);
      await q("update anotacoes set resolvida_em = null where id = $1", [
        doCliente.id,
      ]);
      expect(
        (
          await q<{ resolvida_por: string | null }>(
            "select resolvida_por from anotacoes where id = $1",
            [doCliente.id],
          )
        )[0].resolvida_por,
      ).toBeNull();
      await expect(
        t.isolado(() =>
          q("update anotacoes set texto = 'outro' where id = $1", [
            doDesigner.id,
          ]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() =>
          q("delete from anotacoes where id = $1", [doDesigner.id]),
        ),
      ).rejects.toThrow(/permission denied/);
      // o atendimento não remove o do designer; o cliente não remove o do designer; o autor remove
      await eu(c.pessoas.atendA);
      await expect(
        t.isolado(() =>
          q("update anotacoes set excluido_em = now() where id = $1", [
            doDesigner.id,
          ]),
        ),
      ).rejects.toThrow(/Só quem escreveu/);
      await eu(c.pessoas.clienteA);
      expect(
        await q(
          "update anotacoes set excluido_em = now() where id = $1 returning id",
          [doDesigner.id],
        ),
      ).toHaveLength(0);
      expect(
        await q(
          "update anotacoes set excluido_em = now() where id = $1 returning id",
          [doCliente.id],
        ),
      ).toHaveLength(1);
      await eu(c.pessoas.designerA);
      expect(
        await q(
          "update anotacoes set excluido_em = now() where id = $1 returning id",
          [doDesigner.id],
        ),
      ).toHaveLength(1);
    });
  });

  it("comentar avisa quem tem etapa na peça; outra agência não vê nada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umaArte(q);
      await eu(c.pessoas.designerA);
      await pin(q, x.versao, "Ajustar a cor");
      await eu(c.pessoas.atendA);
      const avisos = await q<{ titulo: string }>(
        "select titulo from notificacoes where titulo like 'Comentário na arte%'",
      );
      expect(avisos).toHaveLength(1);
      await eu(c.pessoas.designerA);
      expect(
        await q(
          "select 1 from notificacoes where titulo like 'Comentário na arte%'",
        ),
      ).toHaveLength(0);
      await q("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      expect(await q("select 1 from anotacoes")).toHaveLength(0);
    });
  });
});
