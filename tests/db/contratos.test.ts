/**
 * Regras de acesso e de saldo dos contratos com franquia.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;

let contratoAgro: string;
let contratoB: string;
let itemPost: string; // mensal, 4 por mês, alerta 75%, pede autorização
let itemBloqueia: string; // vigência, 1, bloqueia excedente
let itemB: string;
let formatoPost: string;
let servicoSocial: string;

const competencia = "2026-12";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);

  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  formatoPost = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).id;
  servicoSocial = (
    await um<{ id: string }>(
      "select id from servicos where agencia_id = $1 and nome = 'Marketing digital'",
      [c.agA],
    )
  ).id;
  const formatoB = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 limit 1",
      [c.agB],
    )
  ).id;

  const contrato = async (
    ag: string,
    cliente: string,
    titulo: string,
    extra = "",
  ) =>
    (
      await um<{ id: string }>(
        `insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio ${extra ? ", franquia_acumulativa" : ""})
         values ($1, $2, $3, 'ativo', '2026-10-01' ${extra ? ", true" : ""}) returning id`,
        [ag, cliente, titulo],
      )
    ).id;
  contratoAgro = await contrato(c.agA, c.clientes.agroSul, "Social media 2026");
  await contrato(c.agA, c.clientes.aurora, "Lançamento Aurora");
  contratoB = await contrato(c.agB, c.clientes.clienteB, "Contrato da B");

  const item = async (
    ag: string,
    contrato: string,
    coluna: string,
    ref: string,
    qtd: number,
    per: string,
    alerta: number,
    regra: string,
  ) =>
    (
      await um<{ id: string }>(
        `insert into contrato_itens (agencia_id, contrato_id, ${coluna}, quantidade, periodicidade, alerta_percentual, regra_excedente)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [ag, contrato, ref, qtd, per, alerta, regra],
      )
    ).id;
  itemPost = await item(
    c.agA,
    contratoAgro,
    "formato_id",
    formatoPost,
    4,
    "mensal",
    75,
    "pedir_autorizacao",
  );
  itemBloqueia = await item(
    c.agA,
    contratoAgro,
    "servico_id",
    servicoSocial,
    1,
    "vigencia",
    100,
    "bloquear",
  );
  itemB = await item(
    c.agB,
    contratoB,
    "formato_id",
    formatoB,
    2,
    "mensal",
    80,
    "pedir_autorizacao",
  );
});
afterAll(() => t.encerrar());

/** Lança movimentos como superusuário (as funções de pedido ainda não existem). */
const lancar = (
  item: string,
  tipo: string,
  qtd = 1,
  comp = competencia,
  estorna: string | null = null,
) =>
  db.query(
    "insert into consumos (agencia_id, contrato_item_id, competencia, tipo, estorna, quantidade) values ($1, $2, $3, $4, $5, $6)",
    [c.agA, item, comp, tipo, estorna, qtd],
  );

const saldo = async (item: string, comp = competencia) =>
  (
    await db.query(
      "select * from saldo_contrato where contrato_item_id = $1 and competencia = $2",
      [item, comp],
    )
  ).rows[0];

describe("quem vê e quem edita contratos", () => {
  it("gestor e atendimento veem; designer e cliente sem acesso, não", async () => {
    expect(
      await contar(c.pessoas.gestorA, c.agA, "select 1 from contratos"),
    ).toBe(2);
    expect(
      await contar(c.pessoas.atendA, c.agA, "select 1 from contratos"),
    ).toBe(2);
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from contratos"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from contrato_itens"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from contratos"),
    ).toBe(0);
  });

  it("contato com 'ver contrato' vê só o contrato do próprio cliente", async () => {
    await db.query(
      "update acessos_cliente set pode_ver_contrato = true where pessoa_id = $1",
      [c.pessoas.clienteA.id],
    );
    const r = await como(c.pessoas.clienteA, c.agA, (q) =>
      q<{ id: string }>("select id from contratos"),
    );
    expect(r).toEqual([{ id: contratoAgro }]);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from contrato_itens"),
    ).toBe(2);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from saldo_contrato"),
    ).toBeGreaterThan(0);
    await db.query(
      "update acessos_cliente set pode_ver_contrato = false where pessoa_id = $1",
      [c.pessoas.clienteA.id],
    );
  });

  it("só quem tem contratos.editar cria e altera", async () => {
    const criar = (p: typeof c.pessoas.gestorA) =>
      como(p, c.agA, (q) =>
        q(
          "insert into contratos (agencia_id, cliente_id, titulo, vigencia_inicio) values ($1, $2, 'Novo', '2027-01-01') returning id",
          [c.agA, c.clientes.aurora],
        ),
      );
    expect(await criar(c.pessoas.gestorA)).toHaveLength(1);
    await expect(criar(c.pessoas.atendA)).rejects.toThrow(/row-level security/);
    const editar = (p: typeof c.pessoas.gestorA) =>
      como(p, c.agA, (q) =>
        q(
          "update contratos set valor_mensal = 3500 where id = $1 returning id",
          [contratoAgro],
        ),
      );
    expect(await editar(c.pessoas.gestorA)).toHaveLength(1);
    expect(await editar(c.pessoas.atendA)).toHaveLength(0);
  });

  it("não aceita o saldo ou a agência por conta própria", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q("update contratos set agencia_id = $1 where id = $2", [
          c.agB,
          contratoAgro,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("outra agência não vê nem mexe", async () => {
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from contratos where agencia_id = $1",
        [c.agA],
      ),
    ).toBe(0);
    expect(await contar(c.pessoas.donoB, c.agB, "select 1 from consumos")).toBe(
      0,
    );
    expect(
      await contar(
        c.pessoas.donoB,
        c.agB,
        "select 1 from saldo_contrato where contrato_id = $1",
        [contratoAgro],
      ),
    ).toBe(0);
    await expect(
      como(c.pessoas.donoB, c.agB, (q) =>
        q(
          "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 1)",
          [c.agB, contratoAgro, formatoPost],
        ),
      ),
    ).rejects.toThrow();
  });
});

describe("itens do contrato", () => {
  it("o item é de um formato ou de um serviço, nunca dos dois nem de nenhum", async () => {
    const inserir = (formato: string | null, servico: string | null) =>
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "insert into contrato_itens (agencia_id, contrato_id, formato_id, servico_id, quantidade) values ($1, $2, $3, $4, 1)",
          [c.agA, contratoAgro, formato, servico],
        ),
      );
    await expect(inserir(null, null)).rejects.toThrow(
      /item_formato_ou_servico/,
    );
    await expect(inserir(formatoPost, servicoSocial)).rejects.toThrow(
      /item_formato_ou_servico/,
    );
  });

  it("não usa formato de outra agência", async () => {
    const formatoDaB = (
      await db.query<{ id: string }>(
        "select id from formatos where agencia_id = $1 limit 1",
        [c.agB],
      )
    ).rows[0].id;
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade) values ($1, $2, $3, 1)",
          [c.agA, contratoAgro, formatoDaB],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("quantidade e alerta têm limites", async () => {
    const inserir = (qtd: number, alerta: number) =>
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, alerta_percentual) values ($1, $2, $3, $4, $5)",
          [c.agA, contratoAgro, formatoPost, qtd, alerta],
        ),
      );
    await expect(inserir(0, 80)).rejects.toThrow(/check constraint/);
    await expect(inserir(3, 0)).rejects.toThrow(/check constraint/);
    await expect(inserir(3, 101)).rejects.toThrow(/check constraint/);
  });
});

describe("consumos (livro-razão)", () => {
  it("ninguém grava direto, nem altera, nem apaga", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "insert into consumos (agencia_id, contrato_item_id, competencia, tipo) values ($1, $2, $3, 'consumo')",
          [c.agA, itemPost, competencia],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await t.isolado(async () => {
      await lancar(itemPost, "reserva");
      await expect(
        t.isolado(() => db.query("update consumos set quantidade = 9")),
      ).rejects.toThrow(/Consumos não podem ser alterados/);
      await expect(
        t.isolado(() => db.query("delete from consumos")),
      ).rejects.toThrow(/Consumos não podem ser alterados/);
    });
  });

  it("estorno precisa dizer o que desfaz; competência precisa ser AAAA-MM", async () => {
    await expect(t.isolado(() => lancar(itemPost, "estorno"))).rejects.toThrow(
      /consumo_estorno/,
    );
    await expect(
      t.isolado(() => lancar(itemPost, "reserva", 1, competencia, "reserva")),
    ).rejects.toThrow(/consumo_estorno/);
    await expect(
      t.isolado(() => lancar(itemPost, "reserva", 1, "12/2026")),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("saldo do contrato", () => {
  it("soma reservas, consumos e estornos; nada fica gravado no item", async () => {
    await t.isolado(async () => {
      await lancar(itemPost, "reserva", 3);
      await lancar(itemPost, "consumo", 1); // a peça concluída vira consumo, saindo da reserva
      await lancar(itemPost, "estorno", 1, competencia, "reserva"); // peça cancelada
      const s = await saldo(itemPost);
      expect(s).toMatchObject({
        contratado: 4,
        reservado: 1,
        consumido: 1,
        saldo: 2,
        excedente: 0,
        em_alerta: false,
      });
      expect(Number(s.percentual)).toBe(50);
    });
  });

  it("avisa ao chegar no % de alerta e mostra o excedente depois de 100%", async () => {
    await t.isolado(async () => {
      await lancar(itemPost, "reserva", 3); // 75% de 4
      expect(await saldo(itemPost)).toMatchObject({
        saldo: 1,
        excedente: 0,
        em_alerta: true,
      });
      await lancar(itemPost, "reserva", 3); // 6 de 4
      const s = await saldo(itemPost);
      expect(s).toMatchObject({
        saldo: 0,
        excedente: 2,
        excedente_autorizado: 0,
      });
      expect(Number(s.percentual)).toBe(150);
    });
  });

  it("item mensal zera a cada competência", async () => {
    await t.isolado(async () => {
      await lancar(itemPost, "consumo", 4, "2026-11");
      expect(await saldo(itemPost, "2026-11")).toMatchObject({
        contratado: 4,
        consumido: 4,
        saldo: 0,
      });
      expect(await saldo(itemPost, "2026-12")).toMatchObject({
        contratado: 4,
        consumido: 0,
        saldo: 4,
      });
    });
  });

  it("franquia acumulativa soma contratado e usado desde o início da vigência", async () => {
    await t.isolado(async () => {
      await db.query(
        "update contratos set franquia_acumulativa = true where id = $1",
        [contratoAgro],
      );
      await lancar(itemPost, "consumo", 4, "2026-10");
      // out, nov e dez = 3 meses x 4 = 12 contratados; 4 já usados
      expect(await saldo(itemPost, "2026-12")).toMatchObject({
        contratado: 12,
        consumido: 4,
        saldo: 8,
      });
      await db.query(
        "update contratos set franquia_acumulativa = false where id = $1",
        [contratoAgro],
      );
    });
  });

  it("item de vigência tem uma linha só, somando tudo", async () => {
    await t.isolado(async () => {
      await lancar(itemBloqueia, "consumo", 1, "2026-11");
      const { rows } = await db.query(
        "select * from saldo_contrato where contrato_item_id = $1",
        [itemBloqueia],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        competencia: "vigencia",
        contratado: 1,
        consumido: 1,
        saldo: 0,
      });
    });
  });

  it("item apagado (lógico) sai do saldo", async () => {
    await t.isolado(async () => {
      await db.query(
        "update contrato_itens set excluido_em = now() where id = $1",
        [itemPost],
      );
      expect(await saldo(itemPost)).toBeUndefined();
    });
  });
});

describe("autorizar excedente", () => {
  const autorizar = (p: typeof c.pessoas.gestorA, item: string, qtd = 2) =>
    como(p, c.agA, async (q) => {
      const [{ autorizar_excedente: id }] = await q<{
        autorizar_excedente: string;
      }>("select autorizar_excedente($1, $2, $3, 450, 'Cliente topou pagar')", [
        item,
        competencia,
        qtd,
      ]);
      const [l] = await q<{
        autorizado_por: string;
        valor: string;
        tipo: string;
      }>("select autorizado_por, valor, tipo from consumos where id = $1", [
        id,
      ]);
      const [s] = await q<{ excedente_autorizado: number }>(
        "select excedente_autorizado from saldo_contrato where contrato_item_id = $1 and competencia = $2",
        [item, competencia],
      );
      return { l, s };
    });

  it("gestor autoriza e fica registrado quem, quando e quanto", async () => {
    const { l, s } = await autorizar(c.pessoas.gestorA, itemPost);
    expect(l).toMatchObject({
      autorizado_por: c.pessoas.gestorA.id,
      tipo: "excedente_autorizado",
    });
    expect(Number(l.valor)).toBe(450);
    expect(s.excedente_autorizado).toBe(2);
  });

  it("atendimento e designer não autorizam", async () => {
    await expect(autorizar(c.pessoas.atendA, itemPost)).rejects.toThrow(
      /Sem permissão/,
    );
    await expect(autorizar(c.pessoas.designerA, itemPost)).rejects.toThrow(
      /Sem permissão/,
    );
  });

  it("item que bloqueia excedente não aceita autorização", async () => {
    await expect(autorizar(c.pessoas.gestorA, itemBloqueia, 1)).rejects.toThrow(
      /bloqueia excedente/,
    );
  });

  it("não autoriza item de outra agência", async () => {
    await expect(autorizar(c.pessoas.gestorA, itemB)).rejects.toThrow(
      /não encontrado/,
    );
  });

  it("anônimo não executa a função", async () => {
    await expect(
      como(null, null, (q) =>
        q("select autorizar_excedente($1, $2, 1)", [itemPost, competencia]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("rastro", () => {
  it("contrato, item e autorização deixam atividade", async () => {
    await t.isolado(async () => {
      await lancar(itemPost, "reserva", 1);
      await como(c.pessoas.gestorA, c.agA, (q) =>
        q("update contrato_itens set quantidade = 6 where id = $1", [itemPost]),
      );
    });
    const { rows } = await db.query<{ tabela: string }>(
      "select distinct tabela from atividades where agencia_id = $1 and tabela in ('contratos', 'contrato_itens')",
      [c.agA],
    );
    expect(rows.map((r) => r.tabela).sort()).toEqual([
      "contrato_itens",
      "contratos",
    ]);
  });
});
