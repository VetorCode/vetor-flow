/** Relatórios do cliente: números do mês, quem vê o quê, relatório fixado e envio automático. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, isolado } = t;
let c: Cenario;
let formato: string;
let pedido: string;
let item: string;
let projeto: string;

type Relatorio = {
  fixado: boolean;
  competencia: string;
  cliente: { nome: string; rodadas_incluidas: number };
  totais: Record<string, number>;
  tempo_resposta_dias: number | null;
  por_formato: { formato: string; total: number; aprovadas: number }[];
  por_marca: { marca: string; total: number }[];
  evolucao: { competencia: string; total: number; aprovadas: number }[];
  franquia?: { formato: string; contratado: number; usado: number }[];
  entregaveis?: { titulo: string; estado: string }[];
  atrasos?: { dias: number; vezes: number };
};

const um = async <T>(sql: string, p: unknown[]) =>
  (await db.query(sql, p)).rows[0] as T;

async function novaPeca(
  status: string,
  rodadas: number,
  competencia = "2026-11",
) {
  return (
    await um<{ id: string }>(
      `insert into pecas (agencia_id, pedido_id, cliente_id, formato_id, contrato_item_id, titulo, competencia, status, rodadas_ajuste_usadas)
       values ($1, $2, $3, $4, $5, 'Post', $6, $7, $8) returning id`,
      [
        c.agA,
        pedido,
        c.clientes.agroSul,
        formato,
        item,
        competencia,
        status,
        rodadas,
      ],
    )
  ).id;
}

const ver = (
  q: (s: string, p?: unknown[]) => Promise<unknown[]>,
  cliente: string,
  mes = "2026-11",
) =>
  q("select public.relatorio_do_cliente($1, $2) as r", [cliente, mes]).then(
    (r) => (r[0] as { r: Relatorio }).r,
  );

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query("update clientes set rodadas_ajuste = 2 where id = $1", [
    c.clientes.agroSul,
  ]);
  formato = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).id;
  const contrato = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  item = (
    await um<{ id: string }>(
      "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 12) returning id",
      [c.agA, contrato, formato],
    )
  ).id;
  pedido = (
    await um<{ id: string }>(
      "insert into pedidos (agencia_id, cliente_id, titulo, estado) values ($1, $2, 'Campanha', 'em_producao') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;

  // novembro: 5 peças que contam e 1 cancelada; outubro: 1
  const aprovada = await novaPeca("aprovada", 0);
  await novaPeca("publicada", 1);
  await novaPeca("concluida", 3);
  await novaPeca("aprovacao_cliente", 0);
  await novaPeca("em_producao", 0);
  await novaPeca("cancelada", 0);
  await novaPeca("aprovada", 0, "2026-10");

  // o cliente respondeu em 2 e em 4 dias (média 3), e uma resposta de dezembro que não entra
  await db.query(
    `insert into tarefas (agencia_id, peca_id, cliente_id, ordem, titulo, tipo, status, iniciada_em, concluida_em)
     values ($1, $2, $3, 1, 'Aprovação', 'aprovacao_cliente', 'concluida', '2026-11-03 10:00', '2026-11-05 10:00'),
            ($1, $2, $3, 2, 'Aprovação 2', 'aprovacao_cliente', 'concluida', '2026-11-10 10:00', '2026-11-14 10:00'),
            ($1, $2, $3, 3, 'Aprovação 3', 'aprovacao_cliente', 'concluida', '2026-11-28 10:00', '2026-12-02 10:00')`,
    [c.agA, aprovada, c.clientes.agroSul],
  );
  await db.query(
    "insert into consumos (agencia_id, contrato_item_id, competencia, tipo, quantidade) values ($1, $2, '2026-11', 'reserva', 5)",
    [c.agA, item],
  );

  // contrato de projeto com dois entregáveis e um atraso do cliente
  projeto = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, tipo, vigencia_inicio) values ($1, $2, 'Estratégia', 'ativo', 'projeto', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  await db.query(
    "insert into contrato_entregaveis (agencia_id, contrato_id, titulo, prazo, estado) values ($1, $2, 'Diagnóstico', '2026-11-20', 'entregue'), ($1, $2, 'Pesquisa', '2026-12-20', 'pendente')",
    [c.agA, projeto],
  );
  await db.query(
    "insert into contrato_atrasos (agencia_id, contrato_id, dias, motivo) values ($1, $2, 7, 'Material não enviado')",
    [c.agA, projeto],
  );
});
afterAll(() => t.encerrar());

describe("números do mês", () => {
  it("a gestão vê os totais, o tempo de resposta, formatos e a evolução", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const r = await ver(q, c.clientes.agroSul);
      expect(r.fixado).toBe(false);
      expect(r.cliente.nome).toBeTruthy();
      expect(r.totais).toMatchObject({
        total: 5,
        aprovadas: 3,
        publicadas: 2,
        em_producao: 1,
        aguardando_cliente: 1,
        canceladas: 1,
        aprovadas_sem_ajuste: 1,
        rodadas: 4,
        pecas_acima_das_rodadas: 1,
      });
      expect(r.tempo_resposta_dias).toBe(3);
      expect(r.por_formato).toEqual([
        { formato: "Post de feed", total: 5, aprovadas: 3 },
      ]);
      expect(r.evolucao).toHaveLength(6);
      expect(r.evolucao.at(-1)).toEqual({
        competencia: "2026-11",
        total: 5,
        aprovadas: 3,
      });
      expect(r.evolucao.at(-2)).toEqual({
        competencia: "2026-10",
        total: 1,
        aprovadas: 1,
      });
      expect(r.por_marca).toEqual([]);
    });
  });

  it("mostra a franquia do contrato recorrente e os entregáveis do projeto", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const r = await ver(q, c.clientes.agroSul);
      expect(r.franquia).toEqual([
        expect.objectContaining({
          formato: "Post de feed",
          contratado: 12,
          usado: 5,
        }),
      ]);
      expect(r.entregaveis?.map((e) => [e.titulo, e.estado])).toEqual([
        ["Diagnóstico", "entregue"],
        ["Pesquisa", "pendente"],
      ]);
      expect(r.atrasos).toEqual({ dias: 7, vezes: 1 });
    });
  });

  it("lista as marcas quando o cliente tem marcas", async () => {
    await isolado(async () => {
      await db.query(
        "insert into marcas (agencia_id, cliente_id, nome, cor) values ($1, $2, 'VIG', '#257de0')",
        [c.agA, c.clientes.agroSul],
      );
      await db.query(
        "update pecas set marca_id = (select id from marcas where nome = 'VIG') where competencia = '2026-11' and status = 'aprovada'",
      );
      const r = await como(c.pessoas.gestorA, c.agA, (q) =>
        ver(q, c.clientes.agroSul),
      );
      expect(r.por_marca).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ marca: "VIG", total: 1 }),
          expect.objectContaining({ marca: "Sem marca", total: 4 }),
        ]),
      );
    });
  });

  it("recusa mês inválido", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        ver(q, c.clientes.agroSul, "2026-13"),
      ),
    ).rejects.toThrow(/mês válido/);
  });
});

describe("quem vê o relatório", () => {
  it("atendimento (Editar clientes) vê o cliente que atende; designer não vê", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      expect((await ver(q, c.clientes.agroSul)).totais.total).toBe(5);
    });
    await expect(
      como(c.pessoas.designerA, c.agA, (q) => ver(q, c.clientes.agroSul)),
    ).rejects.toThrow(/Sem acesso/);
  });

  it("outra agência e outro cliente ficam de fora", async () => {
    await expect(
      como(c.pessoas.donoB, c.agB, (q) => ver(q, c.clientes.agroSul)),
    ).rejects.toThrow(/Sem acesso|não encontrado/);
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) => ver(q, c.clientes.aurora)),
    ).rejects.toThrow(/Sem acesso/);
  });

  it("o contato do cliente só vê com 'Vê resultados' e sem franquia se não puder ver contrato", async () => {
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) => ver(q, c.clientes.agroSul)),
    ).rejects.toThrow(/Sem acesso/);

    await isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_ver_resultados = true, pode_ver_contrato = false where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      const r = await como(c.pessoas.clienteA, c.agA, (q) =>
        ver(q, c.clientes.agroSul),
      );
      expect(r.totais.total).toBe(5);
      expect(r).not.toHaveProperty("franquia");
      expect(r).not.toHaveProperty("entregaveis");
      expect(r).not.toHaveProperty("atrasos");
    });

    await isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_ver_resultados = true, pode_ver_contrato = true where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      const r = await como(c.pessoas.clienteA, c.agA, (q) =>
        ver(q, c.clientes.agroSul),
      );
      expect(r.franquia).toHaveLength(1);
      expect(r.atrasos?.dias).toBe(7);
    });
  });
});

describe("relatório fixado", () => {
  it("depois de gerado, o mês não muda mais; refazer atualiza", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      await q("select public.gerar_relatorio($1, '2026-11')", [
        c.clientes.agroSul,
      ]);
      expect((await ver(q, c.clientes.agroSul)).fixado).toBe(true);
    });
    await isolado(async () => {
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        await q("select public.gerar_relatorio($1, '2026-11')", [
          c.clientes.agroSul,
        ]);
        // uma peça nova aparece no meio do mês (inserida como administrador do banco)
        await db.query("reset role");
        await db.query(
          `insert into pecas (agencia_id, pedido_id, cliente_id, formato_id, contrato_item_id, titulo, competencia, status)
           values ($1, $2, $3, $4, $5, 'Nova', '2026-11', 'em_producao')`,
          [c.agA, pedido, c.clientes.agroSul, formato, item],
        );
        await db.query("set local role authenticated");
        expect((await ver(q, c.clientes.agroSul)).totais.total).toBe(5);
        await q("select public.gerar_relatorio($1, '2026-11')", [
          c.clientes.agroSul,
        ]);
        expect((await ver(q, c.clientes.agroSul)).totais.total).toBe(6);
      });
    });
  });

  it("não gera mês que ainda não começou nem sem permissão", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q("select public.gerar_relatorio($1, '2099-01')", [c.clientes.agroSul]),
      ),
    ).rejects.toThrow(/ainda não começou/);
    await expect(
      como(c.pessoas.designerA, c.agA, (q) =>
        q("select public.gerar_relatorio($1, '2026-11')", [c.clientes.agroSul]),
      ),
    ).rejects.toThrow(/Sem permissão/);
  });

  it("a coluna 'dados' não é legível direto; as demais só para quem pode ver", async () => {
    await isolado(async () => {
      await db.query(
        "insert into relatorios_gerados (agencia_id, cliente_id, competencia, dados) values ($1, $2, '2026-11', '{}')",
        [c.agA, c.clientes.agroSul],
      );
      await expect(
        como(c.pessoas.gestorA, c.agA, (q) =>
          q("select dados from relatorios_gerados"),
        ),
      ).rejects.toThrow(/permission denied/);
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        expect(
          await q("select competencia from relatorios_gerados"),
        ).toHaveLength(1);
      });
      await como(c.pessoas.designerA, c.agA, async (q) => {
        expect(
          await q("select competencia from relatorios_gerados"),
        ).toHaveLength(0);
      });
      await como(c.pessoas.clienteA, c.agA, async (q) => {
        expect(
          await q("select competencia from relatorios_gerados"),
        ).toHaveLength(0);
      });
    });
  });
});

describe("recorrência", () => {
  it("o atendimento configura; designer e cliente não enxergam nem criam", async () => {
    await isolado(async () => {
      await como(c.pessoas.atendA, c.agA, async (q) => {
        await q(
          "insert into relatorios_agendados (agencia_id, cliente_id, dia_do_mes, pdf_formato, emails_extras) values ($1, $2, 5, 'horizontal', '{a@b.com}')",
          [c.agA, c.clientes.agroSul],
        );
        await q(
          "update relatorios_agendados set dia_do_mes = 3 where cliente_id = $1",
          [c.clientes.agroSul],
        );
        const [l] = await q<{ dia_do_mes: number; pdf_formato: string }>(
          "select dia_do_mes, pdf_formato from relatorios_agendados",
        );
        expect(l).toEqual({ dia_do_mes: 3, pdf_formato: "horizontal" });
      });
    });
    await expect(
      como(c.pessoas.designerA, c.agA, (q) =>
        q(
          "insert into relatorios_agendados (agencia_id, cliente_id) values ($1, $2)",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) =>
        q(
          "insert into relatorios_agendados (agencia_id, cliente_id) values ($1, $2)",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("aceita só dia de 1 a 28, um agendamento por cliente e até 5 e-mails extras", async () => {
    await expect(
      isolado(() =>
        db.query(
          "insert into relatorios_agendados (agencia_id, cliente_id, dia_do_mes) values ($1, $2, 29)",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/dia_do_mes/);
    await expect(
      isolado(() =>
        db.query(
          "insert into relatorios_agendados (agencia_id, cliente_id, emails_extras) values ($1, $2, '{a@a.com,b@a.com,c@a.com,d@a.com,e@a.com,f@a.com}')",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/emails_extras/);
    await expect(
      isolado(async () => {
        await db.query(
          "insert into relatorios_agendados (agencia_id, cliente_id) values ($1, $2)",
          [c.agA, c.clientes.agroSul],
        );
        await db.query(
          "insert into relatorios_agendados (agencia_id, cliente_id) values ($1, $2)",
          [c.agA, c.clientes.agroSul],
        );
      }),
    ).rejects.toThrow(/duplicate key/);
  });

  it("as funções do envio automático só rodam com a chave de serviço", async () => {
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select * from relatorios_devidos('2026-12-09')"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q("select gerar_relatorio_automatico($1, $2, '2026-11')", [
          c.agA,
          c.clientes.agroSul,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("o servidor descobre o que está devido, gera uma vez e não repete", async () => {
    await isolado(async () => {
      await db.query(
        "insert into relatorios_agendados (agencia_id, cliente_id, dia_do_mes) values ($1, $2, 1), ($1, $3, 20)",
        [c.agA, c.clientes.agroSul, c.clientes.aurora],
      );
      await db.query("set local role service_role");
      const devidos = await db.query(
        "select cliente_id, competencia from relatorios_devidos('2026-12-09')",
      );
      // o dia 20 ainda não chegou
      expect(devidos.rows).toEqual([
        { cliente_id: c.clientes.agroSul, competencia: "2026-11" },
      ]);

      const g = await db.query(
        "select gerar_relatorio_automatico($1, $2, '2026-11') as id",
        [c.agA, c.clientes.agroSul],
      );
      expect(g.rows[0].id).toBeTruthy();
      const g2 = await db.query(
        "select gerar_relatorio_automatico($1, $2, '2026-11') as id",
        [c.agA, c.clientes.agroSul],
      );
      expect(g2.rows[0].id).toBeNull();
      const depois = await db.query(
        "select * from relatorios_devidos('2026-12-09')",
      );
      expect(depois.rows).toHaveLength(0);
      // dia 20 chegou: o outro cliente fica devido, mas sem peças nem entregáveis não gera relatório vazio
      const dia20 = await db.query(
        "select cliente_id from relatorios_devidos('2026-12-20')",
      );
      expect(dia20.rows).toEqual([{ cliente_id: c.clientes.aurora }]);
      const vazio = await db.query(
        "select gerar_relatorio_automatico($1, $2, '2026-11') as id",
        [c.agA, c.clientes.aurora],
      );
      expect(vazio.rows[0].id).toBeNull();
    });
  });
});
