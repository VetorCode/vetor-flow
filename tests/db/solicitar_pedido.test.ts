/** Pedido pelo portal: só o cliente com acesso de solicitar, só do próprio cliente, com limites. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const pedir = (
  q: Consulta,
  cliente: string,
  extra: Partial<{
    titulo: string;
    texto: string;
    prazo: string | null;
    links: string[];
  }> = {},
) =>
  q<{ id: string }>("select solicitar_pedido($1, $2, $3, $4, $5, $6) as id", [
    cliente,
    extra.titulo ?? "Post do Dia do Campo",
    extra.texto ??
      "Precisamos de um post para o Dia do Campo, com a foto da equipe.",
    "Engajar produtores",
    extra.prazo ?? null,
    extra.links ?? [],
  ]);

describe("pedido pelo portal", () => {
  it("o cliente abre o pedido em triagem; a equipe vê, com links e o prazo desejado", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      const [{ id }] = await pedir(q, c.clientes.agroSul, {
        prazo: "2099-12-20",
        links: ["https://www.instagram.com/p/abc", " "],
      });
      const [p] = await q<{
        origem: string;
        estado: string;
        cliente_id: string;
        criado_por: string;
        briefing: string;
        numero: number;
      }>(
        "select origem, estado, cliente_id, criado_por, briefing, numero from pedidos where id = $1",
        [id],
      );
      expect(p).toMatchObject({
        origem: "portal",
        estado: "triagem",
        cliente_id: c.clientes.agroSul,
        criado_por: c.pessoas.clienteA.id,
      });
      expect(p.briefing).not.toContain("Prazo desejado");
      const [pz] = await q<{
        prazo_sugerido: string;
        prazo_situacao: string;
        prazo_prometido: string | null;
      }>(
        "select prazo_sugerido::text, prazo_situacao, prazo_prometido::text from pedidos where id = $1",
        [id],
      );
      // o prazo do cliente é só sugestão: o oficial fica em branco até o atendimento definir
      expect(pz).toEqual({
        prazo_sugerido: "2099-12-20",
        prazo_situacao: "aguardando",
        prazo_prometido: null,
      });
      expect(p.numero).toBeGreaterThan(0);
      // o link vira referência do pedido (conferido como superusuário; o cliente não lê referências)
      await db.query("reset role");
      expect(
        (
          await db.query(
            "select 1 from referencias where pedido_id = $1 and tipo = 'link'",
            [id],
          )
        ).rowCount,
      ).toBe(1);
    });
  });

  it("a equipe do cliente vê o pedido do portal e o atendimento é avisado da triagem", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      const [{ id }] = await pedir(q, c.clientes.agroSul);
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.atendA.id,
          email: c.pessoas.atendA.email,
          role: "authenticated",
          agencia_id: c.agA,
        }),
      ]);
      expect(await q("select 1 from pedidos where id = $1", [id])).toHaveLength(
        1,
      );
      expect(
        await q("select 1 from referencias where pedido_id = $1", [id]),
      ).toHaveLength(0);
      expect(
        await q("select 1 from notificacoes where tipo = 'triagem'"),
      ).toHaveLength(1);
      // outra agência não enxerga
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      expect(await q("select 1 from pedidos where id = $1", [id])).toHaveLength(
        0,
      );
    });
  });

  it("recusa quem não é cliente, quem não pode solicitar e cliente de outro cadastro", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await expect(
        t.isolado(() => pedir(q, c.clientes.agroSul)),
      ).rejects.toThrow(/Só o cliente/);
    });
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      await expect(
        t.isolado(() => pedir(q, c.clientes.aurora)),
      ).rejects.toThrow(/não tem permissão/);
      await expect(
        t.isolado(() =>
          q(
            "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Direto')",
            [c.agA, c.clientes.agroSul],
          ),
        ),
      ).rejects.toThrow(/row-level security/);
    });
    await t.isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_solicitar = false where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      await como(c.pessoas.clienteA, c.agA, async (q) => {
        await expect(
          t.isolado(() => pedir(q, c.clientes.agroSul)),
        ).rejects.toThrow(/não tem permissão/);
      });
    });
  });

  it("valida título, descrição, prazo e links; limita 10 pedidos por dia", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      await expect(
        t.isolado(() => pedir(q, c.clientes.agroSul, { titulo: "a" })),
      ).rejects.toThrow(/título/);
      await expect(
        t.isolado(() => pedir(q, c.clientes.agroSul, { texto: "curto" })),
      ).rejects.toThrow(/Descreva/);
      await expect(
        t.isolado(() => pedir(q, c.clientes.agroSul, { prazo: "2020-01-01" })),
      ).rejects.toThrow(/prazo sugerido já passou/);
      await expect(
        t.isolado(() =>
          pedir(q, c.clientes.agroSul, { links: ["javascript:alert(1)"] }),
        ),
      ).rejects.toThrow(/não parece válido/);
      await expect(
        t.isolado(() =>
          pedir(q, c.clientes.agroSul, {
            links: Array(11).fill("https://a.com"),
          }),
        ),
      ).rejects.toThrow(/no máximo 10 links/);
      for (let i = 0; i < 10; i++)
        await pedir(q, c.clientes.agroSul, { titulo: `Pedido ${i + 1}` });
      await expect(pedir(q, c.clientes.agroSul)).rejects.toThrow(
        /muitos pedidos/,
      );
    });
  });
});
