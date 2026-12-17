/**
 * Pedidos, peças e tarefas: acesso, triagem com reserva de franquia, prazos em dias
 * úteis, fluxo das tarefas, consumo, estorno e rastro.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import {
  criarCenario,
  type Cenario,
  type Pessoa,
  fluxoComEtapaAtendimento,
} from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

let contratoAgro: string;
let contratoRascunho: string;
let contratoAurora: string;
let itemPost: string; // formato Post de feed: 4 por mês, pede autorização
let itemSocial: string; // serviço Social media: 3 por mês, bloqueia
let fPost: string;
let fCarrossel: string;
let fCriativo: string; // serviço que o contrato NÃO cobre

const COMP = "2026-12";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  // fluxo com etapa de Atendimento e sem entregas: estes testes cuidam só do andamento
  await fluxoComEtapaAtendimento(db, c.agA);
  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  const formato = async (nome: string) =>
    (
      await um<{ id: string }>(
        "select id from formatos where agencia_id = $1 and nome = $2",
        [c.agA, nome],
      )
    ).id;
  fPost = await formato("Post de feed");
  fCarrossel = await formato("Carrossel");
  fCriativo = await formato("Peça de design");
  const social = (
    await um<{ id: string }>(
      "select id from servicos where agencia_id = $1 and nome = 'Marketing digital'",
      [c.agA],
    )
  ).id;

  const contrato = async (cliente: string, titulo: string, status: string) =>
    (
      await um<{ id: string }>(
        "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, $3, $4, '2026-10-01') returning id",
        [c.agA, cliente, titulo, status],
      )
    ).id;
  contratoAgro = await contrato(c.clientes.agroSul, "Social 2026", "ativo");
  contratoRascunho = await contrato(c.clientes.agroSul, "Rascunho", "rascunho");
  contratoAurora = await contrato(c.clientes.aurora, "Aurora", "ativo");

  itemPost = (
    await um<{ id: string }>(
      "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 4, 'pedir_autorizacao') returning id",
      [c.agA, contratoAgro, fPost],
    )
  ).id;
  itemSocial = (
    await um<{ id: string }>(
      "insert into contrato_itens (agencia_id, contrato_id, servico_id, quantidade, regra_excedente) values ($1, $2, $3, 3, 'bloquear') returning id",
      [c.agA, contratoAgro, social],
    )
  ).id;
});
afterAll(() => t.encerrar());

const eu = (p: Pessoa, agencia = c.agA) =>
  db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub: p.id,
      email: p.email,
      role: "authenticated",
      agencia_id: agencia,
    }),
  ]);

/** Envia uma versão interna para a peça (a aprovação do cliente só começa com uma). */
const enviarVersao = (
  q: Consulta,
  peca: string,
  cliente = c.clientes.agroSul,
) =>
  q(
    "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'arte.png', $3)",
    [c.agA, peca, `${c.agA}/pecas/${cliente}/${peca}/${randomUUID()}.png`],
  );
const aprovarVersao = async (q: Consulta, peca: string) => {
  const [v] = await q<{ id: string }>(
    "select id from versoes where peca_id = $1 and estado = 'enviada'",
    [peca],
  );
  await q("select decidir_versao($1, 'aprovar', null)", [v.id]);
};

/** Põe a pessoa na equipe do cliente (como superusuário; use dentro de t.isolado). */
const vincular = (p: Pessoa, cliente: string) =>
  db.query(
    "insert into cliente_equipe (agencia_id, cliente_id, pessoa_id) values ($1, $2, $3)",
    [c.agA, cliente, p.id],
  );

const linhas = (
  formato: string,
  quantidade = 1,
  data: string | null = "2026-12-18",
) =>
  JSON.stringify([{ formato_id: formato, quantidade, data_publicacao: data }]);

async function novoPedido(
  q: Consulta,
  cliente = c.clientes.agroSul,
  titulo = "Campanha de dezembro",
) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, $3) returning id",
    [c.agA, cliente, titulo],
  );
  return p.id;
}
const triar = (q: Consulta, pedido: string, contrato: string, pecas: string) =>
  q("select triar_pedido($1, $2, $3::jsonb) as n", [pedido, contrato, pecas]);

const saldo = async (item: string, comp = COMP) =>
  (
    await db.query(
      "select * from saldo_contrato where contrato_item_id = $1 and competencia = $2",
      [item, comp],
    )
  ).rows[0];

describe("dias úteis", () => {
  it("pula sábado e domingo, para frente e para trás", async () => {
    const r = async (d: string, n: number) =>
      (
        await db.query<{ d: string }>(
          "select to_char(app.somar_dias_uteis($1::date, $2), 'YYYY-MM-DD') as d",
          [d, n],
        )
      ).rows[0].d;
    expect(await r("2026-12-11", 1)).toBe("2026-12-14"); // sexta + 1 = segunda
    expect(await r("2026-12-14", -1)).toBe("2026-12-11"); // segunda - 1 = sexta
    expect(await r("2026-12-12", 1)).toBe("2026-12-14"); // sábado + 1 = segunda
    expect(await r("2026-12-10", 0)).toBe("2026-12-10");
    expect(await r("2026-12-10", 5)).toBe("2026-12-17");
  });
});

describe("criar pedido", () => {
  it("atendimento cria, numera em sequência e começa na triagem", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await novoPedido(q);
      await novoPedido(q, c.clientes.aurora, "Outro");
      const r = await q<{ numero: number; estado: string; origem: string }>(
        "select numero, estado, origem from pedidos order by numero",
      );
      expect(r.map((x) => x.numero)).toEqual([1, 2]);
      expect(r[0]).toMatchObject({ estado: "triagem", origem: "painel" });
    });
  });

  it("a numeração é por agência", async () => {
    await como(c.pessoas.donoB, c.agB, async (q) => {
      const [p] = await q<{ numero: number }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Da B') returning numero",
        [c.agB, c.clientes.clienteB],
      );
      expect(p.numero).toBe(1);
    });
  });

  it("designer e cliente não criam; ninguém define estado ou contrato na mão", async () => {
    await expect(
      como(c.pessoas.designerA, c.agA, (q) => novoPedido(q)),
    ).rejects.toThrow(/row-level security/);
    await expect(
      como(c.pessoas.clienteA, c.agA, (q) => novoPedido(q)),
    ).rejects.toThrow(/row-level security/);
    await expect(
      como(c.pessoas.atendA, c.agA, (q) =>
        q(
          "insert into pedidos (agencia_id, cliente_id, titulo, estado) values ($1, $2, 'X1', 'concluido')",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      como(c.pessoas.atendA, c.agA, async (q) => {
        const id = await novoPedido(q);
        await q("update pedidos set estado = 'concluido' where id = $1", [id]);
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("não cria pedido para cliente de outra agência", async () => {
    await expect(
      como(c.pessoas.atendA, c.agA, (q) => novoPedido(q, c.clientes.clienteB)),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("triagem: peças, reserva e tarefas", () => {
  it("cria as peças, reserva a franquia e gera as tarefas do formato", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      const [{ n }] = await triar(
        q,
        pedido,
        contratoAgro,
        JSON.stringify([
          {
            formato_id: fPost,
            quantidade: 2,
            data_publicacao: "2026-12-18",
            titulo: "Natal",
          },
          { formato_id: fCarrossel, data_publicacao: "2026-12-22" },
        ]),
      );
      expect(n).toBe(3);
      const [ped] = await q<{ estado: string; contrato_id: string }>(
        "select estado, contrato_id from pedidos where id = $1",
        [pedido],
      );
      expect(ped).toEqual({ estado: "em_producao", contrato_id: contratoAgro });
      const pecas = await q<{
        titulo: string;
        status: string;
        competencia: string;
      }>(
        "select titulo, status, competencia from pecas where pedido_id = $1 order by titulo",
        [pedido],
      );
      expect(pecas.map((p) => p.titulo)).toEqual([
        "Carrossel",
        "Natal 1/2",
        "Natal 2/2",
      ]);
      expect(
        pecas.every(
          (p) => p.status === "em_producao" && p.competencia === COMP,
        ),
      ).toBe(true);
      expect(await contar(null, null, "select 1")).toBe(1); // sanidade do helper
    });
  });

  it("cada peça reserva 1 na franquia do item certo (formato primeiro, serviço depois)", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(
        q,
        pedido,
        contratoAgro,
        JSON.stringify([
          { formato_id: fPost, quantidade: 2, data_publicacao: "2026-12-18" },
          { formato_id: fCarrossel, data_publicacao: "2026-12-22" },
        ]),
      );
      const s1 = (
        await q(
          "select reservado, consumido, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
          [itemPost, COMP],
        )
      )[0];
      const s2 = (
        await q(
          "select reservado, consumido, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
          [itemSocial, COMP],
        )
      )[0];
      expect(s1).toMatchObject({ reservado: 2, consumido: 0, saldo: 2 });
      expect(s2).toMatchObject({ reservado: 1, consumido: 0, saldo: 2 });
    });
  });

  it("prazos em dias úteis, para trás a partir da publicação", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2027-12-17")); // sexta
      const tarefas = await q<{
        titulo: string;
        prazo: string;
        status: string;
        tipo: string;
      }>(
        "select t.titulo, to_char(t.prazo, 'YYYY-MM-DD') as prazo, t.status, t.tipo from tarefas t join pecas p on p.id = t.peca_id where p.pedido_id = $1 order by t.ordem",
        [pedido],
      );
      expect(tarefas.map((x) => [x.titulo, x.prazo])).toEqual([
        ["Atendimento", "2027-12-06"],
        ["Briefing", "2027-12-07"],
        ["Conteúdo", "2027-12-08"],
        ["Aprovação interna", "2027-12-09"],
        ["Design", "2027-12-13"],
        ["Aprovação interna", "2027-12-14"],
        ["Aprovação do cliente", "2027-12-16"],
        ["Agendamento", "2027-12-17"],
      ]);
      // só a primeira começa; a última antes da publicação vence na própria data
      expect(tarefas.map((x) => x.status)).toEqual([
        "em_andamento",
        ...Array(7).fill("pendente"),
      ]);
    });
  });

  it("entrega perto: nenhuma tarefa nasce com prazo no passado", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      const emTresDias = new Date(Date.now() + 3 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, emTresDias));
      const [r] = await q<{ passadas: number; fora_de_ordem: number }>(
        `select count(*) filter (where t.prazo < app.hoje())::int as passadas,
                count(*) filter (where t.prazo < lag_prazo)::int as fora_de_ordem
           from (select t.prazo, lag(t.prazo) over (order by t.ordem) as lag_prazo
                   from tarefas t join pecas p on p.id = t.peca_id where p.pedido_id = $1) t`,
        [pedido],
      );
      expect(r).toEqual({ passadas: 0, fora_de_ordem: 0 });
    });
  });

  it("o prazo oficial definido pelo atendimento manda na data da peça e nas tarefas abertas", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2099-12-17"));
      const ler = () =>
        q<{ pub: string; prazos: string[] }>(
          `select p.data_publicacao::text as pub,
                  array_agg(t.prazo::text order by t.ordem) filter (where not t.pos_publicacao) as prazos
             from pecas p join tarefas t on t.peca_id = p.id where p.pedido_id = $1 group by p.id`,
          [pedido],
        );
      const [antes] = await ler();
      expect(antes.pub).toBe("2099-12-17");
      await q("select definir_prazo_pedido($1, '2099-12-21', null)", [pedido]);
      const [depois] = await ler();
      expect(depois.pub).toBe("2099-12-21");
      // cada tarefa andou 4 dias junto com a entrega
      expect(depois.prazos).toEqual(
        antes.prazos.map((d) =>
          new Date(Date.parse(`${d}T12:00:00Z`) + 4 * 86_400_000)
            .toISOString()
            .slice(0, 10),
        ),
      );
    });
  });

  it("sem data de publicação, os prazos contam para frente a partir de hoje", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, null));
      const [r] = await q<{ ok: boolean }>(
        `select bool_and(t.prazo = case t.ordem when 1 then app.somar_dias_uteis(app.hoje(), 1)
                                               when 8 then app.somar_dias_uteis(app.hoje(), 10) end
                         or t.ordem not in (1, 8)) as ok
         from tarefas t join pecas p on p.id = t.peca_id where p.pedido_id = $1`,
        [pedido],
      );
      expect(r.ok).toBe(true);
    });
  });

  it("peça com data de outro mês pesa na franquia daquele mês", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2027-01-15"));
      const r = await q(
        "select reservado from saldo_contrato where contrato_item_id = $1 and competencia = '2027-01'",
        [itemPost],
      );
      expect(r[0]).toMatchObject({ reservado: 1 });
      expect(
        (
          await q(
            "select reservado from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ reservado: 0 });
    });
  });

  it("só quem tem pedidos.triar tria; só uma vez", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await expect(
        t.isolado(async () => {
          await eu(c.pessoas.designerA);
          await triar(q, pedido, contratoAgro, linhas(fPost));
        }),
      ).rejects.toThrow(/Sem permissão para triar/);
      await triar(q, pedido, contratoAgro, linhas(fPost));
      await expect(
        t.isolado(() => triar(q, pedido, contratoAgro, linhas(fPost))),
      ).rejects.toThrow(/já foi triado/);
    });
  });

  it("contrato de rascunho, de outro cliente ou sem franquia para o formato é recusado", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await expect(
        t.isolado(() => triar(q, pedido, contratoRascunho, linhas(fPost))),
      ).rejects.toThrow(/precisa estar Ativo/);
      await expect(
        t.isolado(() => triar(q, pedido, contratoAurora, linhas(fPost))),
      ).rejects.toThrow(/Contrato inválido/);
      await expect(
        t.isolado(() => triar(q, pedido, contratoAgro, linhas(fCriativo))),
      ).rejects.toThrow(/não tem franquia para "Peça de design"/);
      await expect(
        t.isolado(() => triar(q, pedido, contratoAgro, "[]")),
      ).rejects.toThrow(/de 1 a 100 linhas/);
    });
  });
});

describe("franquia na triagem", () => {
  it("sem saldo, recusa tudo e não deixa nada pela metade", async () => {
    const antes = (await db.query("select count(*)::int as n from pecas"))
      .rows[0].n;
    await expect(
      como(c.pessoas.atendA, c.agA, async (q) => {
        const pedido = await novoPedido(q);
        await triar(q, pedido, contratoAgro, linhas(fPost, 5)); // contratado: 4
      }),
    ).rejects.toThrow(/Peça a autorização do excedente/);
    expect(
      (await db.query("select count(*)::int as n from pecas")).rows[0].n,
    ).toBe(antes);
    expect((await saldo(itemPost)) ?? { reservado: 0 }).toMatchObject({
      reservado: 0,
    });
  });

  it("com excedente autorizado, a peça passa e fica marcada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      await q("select autorizar_excedente($1, $2, 1, 300, 'ok')", [
        itemPost,
        COMP,
      ]);
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 5));
      const r = await q<{ excedente: boolean }>(
        "select excedente from pecas where pedido_id = $1 order by excedente",
        [pedido],
      );
      expect(r.filter((x) => x.excedente)).toHaveLength(1);
      expect(
        (
          await q(
            "select excedente, excedente_autorizado from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({
        excedente: 1,
        excedente_autorizado: 1,
      });
      // a sexta peça já não cabe
      await expect(
        t.isolado(() => triar(q, pedido, contratoAgro, linhas(fPost, 1))),
      ).rejects.toThrow(/triado/);
    });
  });

  it("item que bloqueia excedente recusa com a regra certa", async () => {
    await expect(
      como(c.pessoas.atendA, c.agA, async (q) => {
        const pedido = await novoPedido(q);
        await triar(q, pedido, contratoAgro, linhas(fCarrossel, 4)); // item do serviço: 3
      }),
    ).rejects.toThrow(/bloqueia excedente/);
  });
});

describe("andamento das tarefas", () => {
  /** Cria um pedido de 1 post triado e devolve ids e um atalho para consultar a peça. */
  async function umPost(q: Consulta) {
    const pedido = await novoPedido(q);
    await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2026-12-18"));
    const [peca] = await q<{ id: string }>(
      "select id from pecas where pedido_id = $1",
      [pedido],
    );
    const tarefa = async (ordem: number) =>
      (
        await q<{ id: string }>(
          "select id from tarefas where peca_id = $1 and ordem = $2",
          [peca.id, ordem],
        )
      )[0].id;
    const status = async () =>
      (
        await q<{ status: string }>("select status from pecas where id = $1", [
          peca.id,
        ])
      )[0].status;
    return { pedido, peca: peca.id, tarefa, status };
  }
  const concluir = (q: Consulta, tarefa: string) =>
    q("select concluir_tarefa($1)", [tarefa]);

  it("percorre o fluxo inteiro: status da peça, consumo da franquia e pedido concluído", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      expect(await x.status()).toBe("em_producao");

      await concluir(q, await x.tarefa(1)); // Atendimento
      await concluir(q, await x.tarefa(2)); // Briefing
      expect(await x.status()).toBe("em_producao");
      await concluir(q, await x.tarefa(3)); // Conteúdo
      expect(await x.status()).toBe("revisao_interna");
      await concluir(q, await x.tarefa(4)); // Aprovação interna
      expect(await x.status()).toBe("em_producao");
      await concluir(q, await x.tarefa(5)); // Design
      expect(await x.status()).toBe("revisao_interna");
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(6))),
      ).rejects.toThrow(/Envie uma versão/);
      await enviarVersao(q, x.peca);
      await concluir(q, await x.tarefa(6)); // Aprovação interna
      expect(await x.status()).toBe("aprovacao_cliente");
      await aprovarVersao(q, x.peca); // Aprovação do cliente (a gestão decide por ele)
      expect(await x.status()).toBe("aprovada");

      expect(
        (
          await q(
            "select reservado, consumido from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ reservado: 1, consumido: 0 });
      await concluir(q, await x.tarefa(8)); // Agendamento
      expect(await x.status()).toBe("concluida");
      expect(
        (
          await q(
            "select reservado, consumido, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ reservado: 0, consumido: 1, saldo: 3 });
      expect(
        (
          await q<{ estado: string }>(
            "select estado from pedidos where id = $1",
            [x.pedido],
          )
        )[0].estado,
      ).toBe("concluido");
    });
  });

  it("cada tarefa começa quando a anterior termina e não dá para pular etapas", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(
        t.isolado(() => concluir(q, null as unknown as string)),
      ).rejects.toThrow();
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(2))),
      ).rejects.toThrow(/ainda não começou/);
      await concluir(q, await x.tarefa(1));
      const r = await q<{ status: string }>(
        "select status from tarefas where peca_id = $1 order by ordem",
        [x.peca],
      );
      expect(r.map((s) => s.status)).toEqual([
        "concluida",
        "em_andamento",
        ...Array(6).fill("pendente"),
      ]);
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(1))),
      ).rejects.toThrow(/já foi concluída/);
    });
  });

  it("só o cargo da tarefa (ou a gestão) conclui; aprovação do cliente não é da equipe", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      // Atendimento e Briefing já nascem com o atendimento da equipe do cliente
      await eu(c.pessoas.designerA);
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(1))),
      ).rejects.toThrow(/com outra pessoa/);
      await eu(c.pessoas.atendA);
      await concluir(q, await x.tarefa(1));
      await concluir(q, await x.tarefa(2));
      // "Conteúdo" é do redator, e ninguém da equipe do cliente tem esse cargo
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(3))),
      ).rejects.toThrow(/cargo desta tarefa/);
      await eu(c.pessoas.designerA);
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(3))),
      ).rejects.toThrow(/cargo desta tarefa/);
      await eu(c.pessoas.gestorA);
      await concluir(q, await x.tarefa(3));
      await eu(c.pessoas.atendA);
      await concluir(q, await x.tarefa(4)); // Aprovação interna
      // "Design" é do designer da equipe
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(5))),
      ).rejects.toThrow(/com outra pessoa/);
      await eu(c.pessoas.designerA);
      await concluir(q, await x.tarefa(5));
      await enviarVersao(q, x.peca);
      await eu(c.pessoas.atendA);
      await concluir(q, await x.tarefa(6));
      await expect(
        t.isolado(async () => concluir(q, await x.tarefa(7))),
      ).rejects.toThrow(/aguardando o cliente/);
    });
  });

  it("tarefa atribuída só pode ser concluída por quem está com ela", async () => {
    await t.isolado(async () => {
      await vincular(c.pessoas.freela, c.clientes.agroSul); // outro designer na equipe do cliente
      await como(c.pessoas.atendA, c.agA, async (q) => {
        const x = await umPost(q);
        await eu(c.pessoas.gestorA);
        for (const n of [1, 2, 3, 4]) await concluir(q, await x.tarefa(n));
        // com dois designers na equipe, ninguém é atribuído sozinho
        expect(
          (
            await q<{ pessoa_id: string | null }>(
              "select pessoa_id from tarefas where id = $1",
              [await x.tarefa(5)],
            )
          )[0].pessoa_id,
        ).toBeNull();
        await eu(c.pessoas.atendA);
        await q("select atribuir_tarefa($1, $2)", [
          await x.tarefa(5),
          c.pessoas.designerA.id,
        ]);
        await eu(c.pessoas.freela); // também designer da equipe, mas a tarefa é do designerA
        await expect(
          t.isolado(async () => concluir(q, await x.tarefa(5))),
        ).rejects.toThrow(/com outra pessoa/);
        await eu(c.pessoas.designerA);
        await concluir(q, await x.tarefa(5));
      });
    });
  });

  it("atribuição exige pessoa da equipe do cliente com o cargo da tarefa", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      const t5 = await x.tarefa(5); // Design (designer)
      await expect(
        t.isolado(() =>
          q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.atendA.id]),
        ),
      ).rejects.toThrow(/não tem o cargo/);
      await expect(
        t.isolado(() =>
          q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.clienteA.id]),
        ),
      ).rejects.toThrow(/equipe da agência/);
      await expect(
        t.isolado(() =>
          q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.donoB.id]),
        ),
      ).rejects.toThrow(/equipe da agência/);
      await expect(
        t.isolado(async () =>
          q("select atribuir_tarefa($1, $2)", [
            await x.tarefa(7),
            c.pessoas.gestorA.id,
          ]),
        ),
      ).rejects.toThrow(/aprovação do cliente/);
      // designer da agência que não está na equipe deste cliente
      await expect(
        t.isolado(() =>
          q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.freela.id]),
        ),
      ).rejects.toThrow(/não está na equipe deste cliente/);
      await q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.designerA.id]);
      await q("select atribuir_tarefa($1, null)", [t5]); // tirar o responsável
      await eu(c.pessoas.designerA);
      await expect(
        t.isolado(() =>
          q("select atribuir_tarefa($1, $2)", [t5, c.pessoas.designerA.id]),
        ),
      ).rejects.toThrow(/Sem permissão/);
    });
  });

  it("as tarefas já nascem com a pessoa da equipe do cliente que tem o cargo", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      const r = await q<{
        ordem: number;
        pessoa_id: string | null;
        cliente_id: string;
      }>(
        "select ordem, pessoa_id, cliente_id from tarefas where peca_id = $1 order by ordem",
        [x.peca],
      );
      const a = c.pessoas.atendA.id;
      const d = c.pessoas.designerA.id;
      // atendimento (1, 2, 4, 6) e designer (5); redator, cliente e social media: ninguém na equipe
      expect(r.map((t) => t.pessoa_id)).toEqual([
        a,
        a,
        null,
        a,
        d,
        a,
        null,
        null,
      ]);
      expect(r.every((t) => t.cliente_id === c.clientes.agroSul)).toBe(true);
      expect(
        (
          await q<{ cliente_id: string }>(
            "select cliente_id from pecas where id = $1",
            [x.peca],
          )
        )[0].cliente_id,
      ).toBe(c.clientes.agroSul);
    });
  });

  it("quando entra alguém com o cargo depois, a etapa que começa pega essa pessoa", async () => {
    await t.isolado(async () => {
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        await concluir(q, await x.tarefa(1));
        // um redator entra na equipe do cliente com a peça já em produção
        await db.query("reset role");
        const redator = c.pessoas.freela;
        await db.query(
          "update membros set cargo_id = $1 where pessoa_id = $2 and agencia_id = $3",
          [c.cargosA.redator, redator.id, c.agA],
        );
        await vincular(redator, c.clientes.agroSul);
        await eu(c.pessoas.gestorA);
        await db.query("set local role authenticated");
        await concluir(q, await x.tarefa(2)); // Briefing termina e o Conteúdo começa
        const [t3] = await q<{ pessoa_id: string | null; status: string }>(
          "select pessoa_id, status from tarefas where peca_id = $1 and ordem = 3",
          [x.peca],
        );
        expect(t3).toEqual({ pessoa_id: redator.id, status: "em_andamento" });
        await eu(redator);
        await concluir(q, await x.tarefa(3));
      });
    });
  });

  it("aprovação interna devolve a peça para a etapa de trabalho anterior, com motivo", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      const devolver = (tarefa: string, motivo: string) =>
        q("select devolver_tarefa($1, $2)", [tarefa, motivo]);
      const estados = async () =>
        (
          await q<{ status: string }>(
            "select status from tarefas where peca_id = $1 order by ordem",
            [x.peca],
          )
        ).map((r) => r.status);

      await eu(c.pessoas.gestorA);
      await concluir(q, await x.tarefa(1));
      await concluir(q, await x.tarefa(2));
      await concluir(q, await x.tarefa(3)); // Conteúdo
      await eu(c.pessoas.atendA);
      expect(await x.status()).toBe("revisao_interna");

      await devolver(await x.tarefa(4), "Texto fraco, falta chamada para ação");
      expect((await estados()).slice(0, 5)).toEqual([
        "concluida",
        "concluida",
        "em_andamento",
        "pendente",
        "pendente",
      ]);
      expect(await x.status()).toBe("em_producao");
      const [conteudo] = await q<{
        motivo_devolucao: string;
        devolucoes: number;
      }>("select motivo_devolucao, devolucoes from tarefas where id = $1", [
        await x.tarefa(3),
      ]);
      expect(conteudo).toEqual({
        motivo_devolucao: "Texto fraco, falta chamada para ação",
        devolucoes: 1,
      });

      // refeito e concluído: segue e limpa o motivo
      await eu(c.pessoas.gestorA);
      await concluir(q, await x.tarefa(3));
      expect(
        (
          await q<{ motivo_devolucao: string | null }>(
            "select motivo_devolucao from tarefas where id = $1",
            [await x.tarefa(3)],
          )
        )[0].motivo_devolucao,
      ).toBeNull();
      expect((await estados()).slice(2, 5)).toEqual([
        "concluida",
        "em_andamento",
        "pendente",
      ]);

      // segunda aprovação interna devolve ao Design, e a etapa do meio volta a aguardar
      await concluir(q, await x.tarefa(4));
      await eu(c.pessoas.designerA);
      await concluir(q, await x.tarefa(5));
      await eu(c.pessoas.atendA);
      await devolver(await x.tarefa(6), "Logo fora de proporção");
      expect((await estados()).slice(3, 7)).toEqual([
        "concluida",
        "em_andamento",
        "pendente",
        "pendente",
      ]);
      expect(
        (
          await q<{ pessoa_id: string }>(
            "select pessoa_id from tarefas where id = $1",
            [await x.tarefa(5)],
          )
        )[0].pessoa_id,
      ).toBe(c.pessoas.designerA.id);

      // o histórico guarda quem devolveu e por quê
      await eu(c.pessoas.gestorA);
      const h = await q(
        "select 1 from atividades where tabela = 'tarefas' and depois ->> 'motivo_devolucao' = 'Logo fora de proporção'",
      );
      expect(h.length).toBeGreaterThan(0);
    });
  });

  it("só aprovação interna em andamento devolve, com motivo, por quem pode agir nela", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      const devolver = (tarefa: string, motivo = "Precisa ajustar") =>
        q("select devolver_tarefa($1, $2)", [tarefa, motivo]);
      await expect(
        t.isolado(async () => devolver(await x.tarefa(1))),
      ).rejects.toThrow(/Só uma aprovação interna/);
      await expect(
        t.isolado(async () => devolver(await x.tarefa(7))),
      ).rejects.toThrow(/Só uma aprovação interna/);
      await expect(
        t.isolado(async () => devolver(await x.tarefa(4))),
      ).rejects.toThrow(/não está em andamento/);
      await eu(c.pessoas.gestorA);
      for (const n of [1, 2, 3]) await concluir(q, await x.tarefa(n));
      await eu(c.pessoas.atendA);
      await expect(
        t.isolado(async () => devolver(await x.tarefa(4), "  ")),
      ).rejects.toThrow(/Explique o motivo/);
      await eu(c.pessoas.designerA);
      await expect(
        t.isolado(async () => devolver(await x.tarefa(4))),
      ).rejects.toThrow(/Só quem tem o cargo/);
      const t4 = await x.tarefa(4);
      await eu(c.pessoas.freela); // fora da equipe do cliente: nem enxerga a tarefa
      await expect(t.isolado(async () => devolver(t4))).rejects.toThrow(
        /não encontrada/,
      );
    });
  });

  it("quem não está na equipe do cliente não conclui, atribui nem cancela nada dele", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      const t1 = await x.tarefa(1);
      await eu(c.pessoas.freela);
      await expect(t.isolado(async () => concluir(q, t1))).rejects.toThrow(
        /não encontrada/,
      );
      await expect(
        t.isolado(() => q("select cancelar_pedido($1)", [x.pedido])),
      ).rejects.toThrow(/Sem permissão/);
    });
    // atendimento sem o cliente na carteira: a função não acha o pedido
    await t.isolado(async () => {
      let pedido = "";
      await como(c.pessoas.atendA, c.agA, async (q) => {
        pedido = await novoPedido(q);
      });
      await db.query(
        "delete from cliente_equipe where pessoa_id = $1 and cliente_id = $2",
        [c.pessoas.atendA.id, c.clientes.agroSul],
      );
      await expect(
        como(c.pessoas.atendA, c.agA, (q) =>
          triar(q, pedido, contratoAgro, linhas(fPost)),
        ),
      ).rejects.toThrow(/Pedido não encontrado/);
      await expect(
        como(c.pessoas.atendA, c.agA, (q) =>
          q("select cancelar_pedido($1)", [pedido]),
        ),
      ).rejects.toThrow(/Pedido não encontrado/);
    });
  });

  it("ninguém muda tarefa, status ou prazo direto na tabela", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(
        t.isolado(() => q("update tarefas set status = 'concluida'")),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() =>
          q("update pecas set status = 'concluida' where id = $1", [x.peca]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        t.isolado(() =>
          q(
            "insert into tarefas (agencia_id, peca_id, ordem, titulo, tipo) values ($1, $2, 99, 'x', 'trabalho')",
            [c.agA, x.peca],
          ),
        ),
      ).rejects.toThrow(/permission denied/);
      // título e plataforma sim, para quem tria
      const r = await q(
        "update pecas set titulo = 'Novo título', plataforma = 'Instagram' where id = $1 returning id",
        [x.peca],
      );
      expect(r).toHaveLength(1);
    });
  });
});

describe("cancelar", () => {
  it("peça cancelada estorna a reserva e cancela as tarefas abertas", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 2));
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1 order by titulo limit 1",
        [pedido],
      );
      await q("select cancelar_peca($1)", [peca.id]);
      expect(
        (
          await q(
            "select reservado, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ reservado: 1, saldo: 3 });
      expect(
        (
          await q<{ n: number }>(
            "select count(*)::int as n from tarefas where peca_id = $1 and status <> 'cancelada'",
            [peca.id],
          )
        )[0].n,
      ).toBe(0);
      expect(
        (
          await q<{ estado: string }>(
            "select estado from pedidos where id = $1",
            [pedido],
          )
        )[0].estado,
      ).toBe("em_producao");
      await expect(
        t.isolado(() => q("select cancelar_peca($1)", [peca.id])),
      ).rejects.toThrow(/já foi cancelada/);
    });
  });

  it("cancelar o pedido estorna todas as peças abertas e encerra o pedido", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 3));
      await q("select cancelar_pedido($1)", [pedido]);
      expect(
        (
          await q(
            "select reservado, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ reservado: 0, saldo: 4 });
      expect(
        (
          await q<{ estado: string }>(
            "select estado from pedidos where id = $1",
            [pedido],
          )
        )[0].estado,
      ).toBe("cancelado");
      await expect(
        t.isolado(() => q("select cancelar_pedido($1)", [pedido])),
      ).rejects.toThrow(/já está encerrado/);
    });
  });

  it("pedido em triagem também pode ser cancelado", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await q("select cancelar_pedido($1)", [pedido]);
      expect(
        (
          await q<{ estado: string }>(
            "select estado from pedidos where id = $1",
            [pedido],
          )
        )[0].estado,
      ).toBe("cancelado");
    });
  });

  it("peça concluída só a gestão cancela, e o consumo é estornado", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2026-12-18"));
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [pedido],
      );
      for (let ordem = 1; ordem <= 8; ordem++) {
        const [tr] = await q<{ id: string }>(
          "select id from tarefas where peca_id = $1 and ordem = $2",
          [peca.id, ordem],
        );
        if (ordem === 6) await enviarVersao(q, peca.id);
        if (ordem === 7) await aprovarVersao(q, peca.id);
        else await q("select concluir_tarefa($1)", [tr.id]);
      }
      await eu(c.pessoas.atendA);
      await expect(
        t.isolado(() => q("select cancelar_peca($1)", [peca.id])),
      ).rejects.toThrow(/só a gestão/);
      await eu(c.pessoas.gestorA);
      await q("select cancelar_peca($1)", [peca.id]);
      expect(
        (
          await q(
            "select consumido, saldo from saldo_contrato where contrato_item_id = $1 and competencia = $2",
            [itemPost, COMP],
          )
        )[0],
      ).toMatchObject({ consumido: 0, saldo: 4 });
    });
  });

  it("designer e cliente não cancelam", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1));
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [pedido],
      );
      for (const p of [c.pessoas.designerA, c.pessoas.clienteA]) {
        await eu(p);
        await expect(
          t.isolado(() => q("select cancelar_peca($1)", [peca.id])),
        ).rejects.toThrow(/Sem permissão/);
        await expect(
          t.isolado(() => q("select cancelar_pedido($1)", [pedido])),
        ).rejects.toThrow(/Sem permissão/);
      }
    });
  });
});

describe("quem vê o quê", () => {
  async function prepararCenario() {
    // pedido do Agro Sul com uma peça aguardando o cliente e outra ainda em produção
    const [{ id: pedido }] = (
      await db.query<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo, estado, contrato_id) values ($1, $2, 'Visível', 'em_producao', $3) returning id",
        [c.agA, c.clientes.agroSul, contratoAgro],
      )
    ).rows;
    const peca = async (titulo: string, status: string) =>
      (
        await db.query<{ id: string }>(
          "insert into pecas (agencia_id, cliente_id, pedido_id, formato_id, contrato_item_id, titulo, competencia, status) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id",
          [
            c.agA,
            c.clientes.agroSul,
            pedido,
            fPost,
            itemPost,
            titulo,
            COMP,
            status,
          ],
        )
      ).rows[0].id;
    const p1 = await peca("Aguardando cliente", "aprovacao_cliente");
    await peca("Em produção", "em_producao");
    await db.query(
      "insert into tarefas (agencia_id, cliente_id, peca_id, ordem, titulo, tipo, status) values ($1, $2, $3, 1, 'Interna', 'trabalho', 'concluida')",
      [c.agA, c.clientes.agroSul, p1],
    );
    const [{ id: pedidoAurora }] = (
      await db.query<{ id: string }>(
        "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Do Aurora') returning id",
        [c.agA, c.clientes.aurora],
      )
    ).rows;
    return { pedido, pedidoAurora };
  }

  it("equipe dos clientes e gestão veem; quem não está na equipe não vê; outra agência não vê nada", async () => {
    await t.isolado(async () => {
      await prepararCenario();
      for (const p of [
        c.pessoas.designerA,
        c.pessoas.atendA,
        c.pessoas.gestorA,
      ]) {
        expect(await contar(p, c.agA, "select 1 from pedidos")).toBe(2);
        expect(await contar(p, c.agA, "select 1 from pecas")).toBe(2);
        expect(await contar(p, c.agA, "select 1 from tarefas")).toBe(1);
      }
      // designer da agência que não atende nenhum cliente: nada
      expect(
        await contar(c.pessoas.freela, c.agA, "select 1 from pedidos"),
      ).toBe(0);
      expect(await contar(c.pessoas.freela, c.agA, "select 1 from pecas")).toBe(
        0,
      );
      expect(
        await contar(c.pessoas.freela, c.agA, "select 1 from tarefas"),
      ).toBe(0);
      expect(
        await contar(
          c.pessoas.donoB,
          c.agB,
          "select 1 from pedidos where agencia_id = $1",
          [c.agA],
        ),
      ).toBe(0);
      expect(await contar(c.pessoas.donoB, c.agB, "select 1 from pecas")).toBe(
        0,
      );
      expect(
        await contar(c.pessoas.donoB, c.agB, "select 1 from tarefas"),
      ).toBe(0);
    });
  });

  it("cliente vê o pedido do próprio cliente, só as peças de aprovação em diante e nenhuma tarefa", async () => {
    await t.isolado(async () => {
      const { pedido } = await prepararCenario();
      const pedidos = await como(c.pessoas.clienteA, c.agA, (q) =>
        q<{ id: string }>("select id from pedidos"),
      );
      expect(pedidos).toEqual([{ id: pedido }]); // o do Aurora não aparece
      const pecas = await como(c.pessoas.clienteA, c.agA, (q) =>
        q<{ titulo: string }>("select titulo from pecas"),
      );
      expect(pecas).toEqual([{ titulo: "Aguardando cliente" }]);
      expect(
        await contar(c.pessoas.clienteA, c.agA, "select 1 from tarefas"),
      ).toBe(0);
    });
  });
});

describe("integridade da franquia", () => {
  it("cada peça tem no máximo uma reserva, um consumo e um estorno", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1));
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [pedido],
      );
      await expect(
        t.isolado(async () => {
          await db.query("reset role");
          return db.query(
            "insert into consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo) values ($1, $2, $3, $4, 'reserva')",
            [c.agA, itemPost, peca.id, COMP],
          );
        }),
      ).rejects.toThrow(/consumos_uma_reserva_por_peca/);
    });
  });
});

describe("rastro", () => {
  it("pedido e peça deixam atividade, com quem fez", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1));
      await db.query("reset role"); // o histórico é lido pela gestão; aqui conferimos direto
      const r = await q<{ tabela: string; ator_id: string }>(
        "select distinct tabela, ator_id from atividades where tabela in ('pedidos', 'pecas') and agencia_id = $1",
        [c.agA],
      );
      expect(r.map((x) => x.tabela).sort()).toEqual(["pecas", "pedidos"]);
      expect(r.every((x) => x.ator_id === c.pessoas.atendA.id)).toBe(true);
    });
  });
});

describe("gerar tarefas da peça", () => {
  it("peça sem tarefas ganha as do formato; peça já com tarefas é barrada", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2027-12-17"));
      const [peca] = await q<{ id: string }>(
        "select id from pecas where pedido_id = $1",
        [pedido],
      );
      await expect(
        t.isolado(() => q("select gerar_tarefas_da_peca($1)", [peca.id])),
      ).rejects.toThrow(/já tem tarefas/);

      // simula uma peça criada quando o formato ainda não tinha tarefas
      await db.query("reset role");
      await db.query("delete from tarefas where peca_id = $1", [peca.id]);
      await db.query("set role authenticated");
      const [r] = await q<{ n: number }>(
        "select gerar_tarefas_da_peca($1) as n",
        [peca.id],
      );
      expect(r.n).toBeGreaterThan(0);
      const [a] = await q<{ n: string }>(
        "select count(*) as n from tarefas where peca_id = $1 and status = 'em_andamento'",
        [peca.id],
      );
      expect(Number(a.n)).toBe(1);
    });
  });

  it("quem não é do atendimento não gera", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await expect(
        t.isolado(() =>
          q("select gerar_tarefas_da_peca($1)", [
            "00000000-0000-0000-0000-000000000000",
          ]),
        ),
      ).rejects.toThrow(/Só o atendimento/);
    });
  });
});

describe("tarefas sem responsável", () => {
  it("passam a ter dono quando a pessoa é vinculada à equipe do cliente", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await db.query("reset role");
      await db.query(
        "update cliente_equipe set excluido_em = now() where cliente_id = $1 and pessoa_id = $2",
        [c.clientes.agroSul, c.pessoas.designerA.id],
      );
      await db.query("set role authenticated");
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2027-12-17"));
      const semDono = async () =>
        Number(
          (
            await q<{ n: string }>(
              "select count(*) as n from tarefas t join pecas p on p.id = t.peca_id where p.pedido_id = $1 and t.pessoa_id is null and t.tipo <> 'aprovacao_cliente'",
              [pedido],
            )
          )[0].n,
        );
      const antes = await semDono();
      expect(antes).toBeGreaterThan(0);
      await db.query("reset role");
      await db.query(
        "update cliente_equipe set excluido_em = null where cliente_id = $1 and pessoa_id = $2",
        [c.clientes.agroSul, c.pessoas.designerA.id],
      );
      await db.query("set role authenticated");
      expect(await semDono()).toBeLessThan(antes);
    });
  });
});

describe("prorrogar aprovação do cliente", () => {
  it("depois das 18h do vencimento prorroga 1 dia útil, empurra o resto e avisa o cliente; antes das 18h não", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const pedido = await novoPedido(q);
      await triar(q, pedido, contratoAgro, linhas(fPost, 1, "2027-12-17"));
      await db.query("reset role");
      const [{ id: peca }] = (
        await db.query<{ id: string }>(
          "select id from pecas where pedido_id = $1",
          [pedido],
        )
      ).rows;
      const hoje = (
        await db.query<{ d: string }>("select app.hoje()::text as d")
      ).rows[0].d;
      // a etapa 1 vira a aprovação do cliente, vencendo hoje
      await db.query(
        "update tarefas set tipo = 'aprovacao_cliente', cargo_id = null, pessoa_id = null, status = 'em_andamento', prazo = $2 where peca_id = $1 and ordem = 1",
        [peca, hoje],
      );
      const prazo = async () =>
        (
          await db.query<{ p: string; n: number }>(
            "select to_char(prazo, 'YYYY-MM-DD') as p, prorrogacoes as n from tarefas where peca_id = $1 and ordem = 1",
            [peca],
          )
        ).rows[0];
      const rodar = async (hora: string) =>
        (
          await db.query<{ n: number }>(
            "select app.prorrogar_aprovacoes_vencidas(($1 || ' ' || $2 || '-03')::timestamptz) as n",
            [hoje, hora],
          )
        ).rows[0].n;

      expect(await rodar("10:00:00")).toBe(0);
      expect((await prazo()).n).toBe(0);

      expect(await rodar("18:05:00")).toBe(1);
      const depois = await prazo();
      expect(depois.n).toBe(1);
      expect(depois.p > hoje).toBe(true);

      const avisos = await db.query(
        "select 1 from notificacoes where tarefa_id = (select id from tarefas where peca_id = $1 and ordem = 1) and pessoa_id = $2 and tipo = 'prazo'",
        [peca, c.pessoas.clienteA.id],
      );
      expect(avisos.rows.length).toBe(1);

      // só a aprovação andou: etapas seguintes e publicação esperam a decisão do atendimento
      const resto = async () =>
        (
          await db.query<{ p: string; pub: string }>(
            "select to_char(t.prazo, 'YYYY-MM-DD') as p, to_char(pc.data_publicacao, 'YYYY-MM-DD') as pub from tarefas t join pecas pc on pc.id = t.peca_id where t.peca_id = $1 and t.ordem = 2",
            [peca],
          )
        ).rows[0];
      const antes = await resto();
      const [pend] = (
        await db.query<{ id: string; dias: number }>(
          "select id, dias from prorrogacoes where peca_id = $1 and estado = 'pendente'",
          [peca],
        )
      ).rows;
      expect(pend.dias).toBeGreaterThan(0);
      await expect(
        t.isolado(() =>
          como(c.pessoas.designerA, c.agA, (q2) =>
            q2("select decidir_prorrogacao($1, true)", [pend.id]),
          ),
        ),
      ).rejects.toThrow(/Só o atendimento/);
      await t.persistente(
        c.pessoas.atendA,
        c.agA,
        "select decidir_prorrogacao($1, true)",
        [pend.id],
      );
      const depoisDecisao = await resto();
      expect(depoisDecisao.pub > antes.pub).toBe(true);
      expect(depoisDecisao.p >= antes.p).toBe(true);

      // chega a 3 e para
      await db.query(
        "update tarefas set prorrogacoes = 3, prazo = $2 where peca_id = $1 and ordem = 1",
        [peca, hoje],
      );
      expect(await rodar("18:05:00")).toBe(0);
      expect((await prazo()).n).toBe(3);
    });
  });
});
