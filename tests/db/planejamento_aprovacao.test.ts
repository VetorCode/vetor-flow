/** Aprovação do planejamento pelo cliente: envio, decisão, trava e quem enxerga. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let plano: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  plano = (
    await db.query(
      "insert into planejamentos_editoriais (agencia_id, cliente_id, nivel, inicio, fim, titulo) values ($1, $2, 'mensal', '2027-01-01', '2027-01-31', 'Janeiro') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await db.query(
    "insert into temas_editoriais (agencia_id, cliente_id, planejamento_id, frente, nome) values ($1, $2, $3, 'Educativo', 'Solo')",
    [c.agA, c.clientes.agroSul, plano],
  );
});
afterAll(() => t.encerrar());

const vistos = (p: Parameters<typeof como>[0]) =>
  como(p, c.agA, async (q) => ({
    planos: (await q("select id from planejamentos_editoriais")).length,
    temas: (await q("select id from temas_editoriais")).length,
  }));

describe("aprovação do planejamento", () => {
  it("rascunho: o cliente não vê; o cliente não envia nem reabre", async () => {
    expect(await vistos(c.pessoas.clienteA)).toEqual({ planos: 0, temas: 0 });
    await expect(
      persistente(c.pessoas.clienteA, c.agA, "select enviar_planejamento($1)", [
        plano,
      ]),
    ).rejects.toThrow();
    await expect(
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select decidir_planejamento($1, true)",
        [plano],
      ),
    ).rejects.toThrow();
  });

  it("enviar, aprovar, travar e reabrir", async () => {
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select enviar_planejamento($1)",
      [plano],
    );
    // o cliente passa a ver o plano e os temas, e é avisado
    expect(await vistos(c.pessoas.clienteA)).toEqual({ planos: 1, temas: 1 });
    const avisos = await persistente(
      c.pessoas.clienteA,
      c.agA,
      "select tipo from notificacoes where tipo = 'planejamento'",
    );
    expect(avisos).toHaveLength(1);
    // outra agência não vê
    expect(await vistos(c.pessoas.donoB)).toEqual({ planos: 0, temas: 0 });
    // travado para a equipe
    await expect(
      persistente(
        c.pessoas.atendA,
        c.agA,
        "update planejamentos_editoriais set titulo = 'X' where id = $1",
        [plano],
      ),
    ).rejects.toThrow(/Reabra/);
    await expect(
      persistente(
        c.pessoas.atendA,
        c.agA,
        "insert into temas_editoriais (agencia_id, cliente_id, planejamento_id, frente, nome) values ($1, $2, $3, 'F', 'N')",
        [c.agA, c.clientes.agroSul, plano],
      ),
    ).rejects.toThrow(/Reabra/);
    // a equipe não decide pelo cliente
    await expect(
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select decidir_planejamento($1, true)",
        [plano],
      ),
    ).rejects.toThrow();
    // pedir ajustes exige dizer o que mudar
    await expect(
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select decidir_planejamento($1, false, '  ')",
        [plano],
      ),
    ).rejects.toThrow(/o que precisa mudar/);
    await persistente(
      c.pessoas.clienteA,
      c.agA,
      "select decidir_planejamento($1, false, 'Mais conteúdo de pecuária')",
      [plano],
    );
    const [p1] = await persistente<{
      situacao: string;
      comentario_cliente: string;
    }>(
      c.pessoas.atendA,
      c.agA,
      "select situacao, comentario_cliente from planejamentos_editoriais where id = $1",
      [plano],
    );
    expect(p1).toEqual({
      situacao: "ajustes",
      comentario_cliente: "Mais conteúdo de pecuária",
    });
    // depois de pedir ajustes a equipe edita, reenvia e o cliente aprova
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "update planejamentos_editoriais set titulo = 'Janeiro 2027' where id = $1",
      [plano],
    );
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select enviar_planejamento($1)",
      [plano],
    );
    await persistente(
      c.pessoas.clienteA,
      c.agA,
      "select decidir_planejamento($1, true)",
      [plano],
    );
    // aprovado não decide de novo
    await expect(
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select decidir_planejamento($1, true)",
        [plano],
      ),
    ).rejects.toThrow(/aguardando/);
    const [p2] = await persistente<{
      situacao: string;
      decidido_por_nome: string;
    }>(
      c.pessoas.atendA,
      c.agA,
      "select situacao, decidido_por_nome from planejamentos_editoriais where id = $1",
      [plano],
    );
    expect(p2.situacao).toBe("aprovado");
    expect(p2.decidido_por_nome).toBeTruthy();
    // a equipe reabre e o cliente deixa de ver
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select reabrir_planejamento($1)",
      [plano],
    );
    expect(await vistos(c.pessoas.clienteA)).toEqual({ planos: 0, temas: 0 });
  });

  it("a equipe não muda a situação por update direto", async () => {
    await expect(
      persistente(
        c.pessoas.atendA,
        c.agA,
        "update planejamentos_editoriais set situacao = 'aprovado' where id = $1",
        [plano],
      ),
    ).rejects.toThrow();
  });
});
