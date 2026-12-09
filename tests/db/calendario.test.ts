/** Feriados nos prazos e datas comemorativas por cliente, com lembrete antecipado. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const um = async (sql: string, params: unknown[] = []) =>
  (await db.query(sql, params)).rows[0] as Record<
    string,
    string | number | null
  >;

describe("feriados nacionais e dias úteis", () => {
  it("calcula a Páscoa e a Sexta-feira Santa de cada ano", async () => {
    // Páscoa: 2025-04-20, 2026-04-05, 2027-03-28
    expect(
      (await um("select to_char(app.pascoa(2025), 'YYYY-MM-DD') as d")).d,
    ).toBe("2025-04-20");
    expect(
      (await um("select to_char(app.pascoa(2026), 'YYYY-MM-DD') as d")).d,
    ).toBe("2026-04-05");
    expect(
      (await um("select to_char(app.pascoa(2027), 'YYYY-MM-DD') as d")).d,
    ).toBe("2027-03-28");
    expect((await um("select app.feriado_nacional('2026-04-03') as f")).f).toBe(
      "Sexta-feira Santa",
    );
    expect((await um("select app.feriado_nacional('2027-03-26') as f")).f).toBe(
      "Sexta-feira Santa",
    );
  });

  it("reconhece os feriados fixos e não marca dia comum nem ponto facultativo", async () => {
    for (const [data, nome] of [
      ["2026-01-01", "Confraternização Universal"],
      ["2026-04-21", "Tiradentes"],
      ["2026-05-01", "Dia do Trabalho"],
      ["2026-09-07", "Independência do Brasil"],
      ["2026-10-12", "Nossa Senhora Aparecida"],
      ["2026-11-02", "Finados"],
      ["2026-11-15", "Proclamação da República"],
      ["2026-11-20", "Dia da Consciência Negra"],
      ["2026-12-25", "Natal"],
    ]) {
      expect(
        (await um("select app.feriado_nacional($1::date) as f", [data])).f,
        data,
      ).toBe(nome);
    }
    expect(
      (await um("select app.feriado_nacional('2026-12-08') as f")).f,
    ).toBeNull();
    expect(
      (await um("select app.feriado_nacional('2026-02-17') as f")).f,
    ).toBeNull(); // Carnaval: ponto facultativo
  });

  it("os prazos em dias úteis pulam sábado, domingo e feriado", async () => {
    const dia = async (data: string, n: number) =>
      (
        await um(
          "select to_char(app.somar_dias_uteis($1::date, $2), 'YYYY-MM-DD') as d",
          [data, n],
        )
      ).d;
    expect(await dia("2026-12-23", 2)).toBe("2026-12-28"); // 24 (qui) e, depois do Natal e do fim de semana, 28 (seg)
    expect(await dia("2026-04-02", 1)).toBe("2026-04-06"); // Sexta-feira Santa e fim de semana
    expect(await dia("2026-12-28", -2)).toBe("2026-12-23"); // contando para trás
    expect(await dia("2026-12-08", 1)).toBe("2026-12-09");
  });
});

describe("datas comemorativas do cliente", () => {
  const nova = (
    q: (s: string, p?: unknown[]) => Promise<unknown[]>,
    extra: Record<string, unknown> = {},
  ) =>
    q(
      "insert into datas_comemorativas (agencia_id, cliente_id, titulo, dia, mes, ano, antecedencia_dias) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [
        c.agA,
        c.clientes.agroSul,
        extra.titulo ?? "Dia do Agricultor",
        extra.dia ?? 28,
        extra.mes ?? 7,
        extra.ano ?? null,
        extra.ant ?? 21,
      ],
    );

  it("o atendimento cria; designer e cliente não; a equipe do cliente lê; outra agência não vê", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      expect(await nova(q)).toHaveLength(1);
    });
    await t.isolado(async () => {
      await db.query(
        "insert into datas_comemorativas (agencia_id, cliente_id, titulo, dia, mes) values ($1, $2, 'Dia do Campo', 10, 6)",
        [c.agA, c.clientes.agroSul],
      );
      await como(c.pessoas.designerA, c.agA, async (q) => {
        expect(await q("select 1 from datas_comemorativas")).toHaveLength(1);
        await expect(t.isolado(() => nova(q))).rejects.toThrow(
          /row-level security/,
        );
      });
      await como(c.pessoas.clienteA, c.agA, async (q) => {
        expect(await q("select 1 from datas_comemorativas")).toHaveLength(0);
        await expect(t.isolado(() => nova(q))).rejects.toThrow(
          /row-level security/,
        );
      });
      await como(c.pessoas.donoB, c.agB, async (q) => {
        expect(await q("select 1 from datas_comemorativas")).toHaveLength(0);
      });
    });
  });

  it("valida o dia do mês, a antecedência e o título", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await expect(
        t.isolado(() => nova(q, { dia: 30, mes: 2 })),
      ).rejects.toThrow(/check/);
      await expect(
        t.isolado(() => nova(q, { dia: 31, mes: 4 })),
      ).rejects.toThrow(/check/);
      await expect(t.isolado(() => nova(q, { ant: 120 }))).rejects.toThrow(
        /check/,
      );
      await expect(t.isolado(() => nova(q, { titulo: "x" }))).rejects.toThrow(
        /check/,
      );
      expect(await nova(q, { dia: 29, mes: 2 })).toHaveLength(1); // 29/02 vale
    });
  });

  it("calcula a próxima ocorrência (todo ano, só um ano, 29/02)", async () => {
    const oc = async (
      dia: number,
      mes: number,
      ano: number | null,
      hoje: string,
    ) =>
      (
        await um(
          "select to_char(app.proxima_ocorrencia($1, $2, $3, $4::date), 'YYYY-MM-DD') as d",
          [dia, mes, ano, hoje],
        )
      ).d;
    expect(await oc(25, 12, null, "2026-12-10")).toBe("2026-12-25");
    expect(await oc(25, 12, null, "2026-12-26")).toBe("2027-12-25");
    expect(await oc(25, 12, 2026, "2026-12-26")).toBeNull();
    expect(await oc(25, 12, 2027, "2026-12-26")).toBe("2027-12-25");
    expect(await oc(29, 2, null, "2026-12-26")).toBe("2027-02-28"); // 2027 não é bissexto
    expect(await oc(29, 2, null, "2027-12-26")).toBe("2028-02-29");
  });

  it("o lembrete antecipado avisa a equipe do cliente uma vez só, dentro da janela", async () => {
    await t.isolado(async () => {
      await db.query(
        "insert into datas_comemorativas (agencia_id, cliente_id, titulo, dia, mes, antecedencia_dias) values ($1, $2, 'Natal Agro Sul', 25, 12, 21)",
        [c.agA, c.clientes.agroSul],
      );
      const conta = async () =>
        Number(
          (
            await um(
              "select count(*)::int as n from notificacoes where tipo = 'data_comemorativa' and cliente_id = $1",
              [c.clientes.agroSul],
            )
          ).n,
        );
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-11-01') as n")).n,
        ),
      ).toBe(0); // antes da janela
      expect(await conta()).toBe(0);
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-12-04') as n")).n,
        ),
      ).toBe(1); // 21 dias antes
      const avisados = await db.query(
        "select pessoa_id, titulo, texto from notificacoes where tipo = 'data_comemorativa' and cliente_id = $1",
        [c.clientes.agroSul],
      );
      const ids = avisados.rows.map((r) => r.pessoa_id);
      expect(ids).toContain(c.pessoas.atendA.id);
      expect(ids).toContain(c.pessoas.designerA.id);
      expect(ids).not.toContain(c.pessoas.clienteA.id); // o cliente não recebe
      expect(avisados.rows[0].titulo).toContain("Natal Agro Sul");
      expect(avisados.rows[0].texto).toContain("faltam 21 dias");
      const antes = await conta();
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-12-05') as n")).n,
        ),
      ).toBe(0); // já avisou
      expect(await conta()).toBe(antes);
      // depois que passou, só avisa no ano seguinte, dentro da janela
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-12-26') as n")).n,
        ),
      ).toBe(0);
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2027-12-10') as n")).n,
        ),
      ).toBe(1);
    });
  });

  it("não avisa por data apagada nem por cliente encerrado", async () => {
    await t.isolado(async () => {
      await db.query(
        "insert into datas_comemorativas (agencia_id, cliente_id, titulo, dia, mes, excluido_em) values ($1, $2, 'Apagada', 25, 12, now())",
        [c.agA, c.clientes.agroSul],
      );
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-12-20') as n")).n,
        ),
      ).toBe(0);
    });
    await t.isolado(async () => {
      await db.query(
        "insert into datas_comemorativas (agencia_id, cliente_id, titulo, dia, mes) values ($1, $2, 'Aurora', 25, 12)",
        [c.agA, c.clientes.aurora],
      );
      await db.query("update clientes set status = 'encerrado' where id = $1", [
        c.clientes.aurora,
      ]);
      expect(
        Number(
          (await um("select app.gerar_lembretes_datas('2026-12-20') as n")).n,
        ),
      ).toBe(0);
    });
  });
});
