/**
 * Agenda de diária (Audiovisual): pedido pelo cliente ou atendimento, saldo do contrato,
 * confirmação pela agência e despesas por diária (custo interno, o cliente não vê).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
const DATA = "2099-03-10";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const formato = (
    await db.query<{ id: string }>(
      "select f.id from formatos f join servicos s on s.id = f.servico_id where f.agencia_id = $1 and s.medida = 'diaria' limit 1",
      [c.agA],
    )
  ).rows[0].id;
  const contrato = (
    await db.query<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Filmagens 2099', 'ativo', '2026-01-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).rows[0].id;
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, periodicidade) values ($1, $2, $3, 2, 'mensal')",
    [c.agA, contrato, formato],
  );
});
afterAll(() => t.encerrar());

const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();
const pedir = (
  p: Cenario["pessoas"][keyof Cenario["pessoas"]],
  cli = c.clientes.agroSul,
  sem = "adicional",
  data = DATA,
  ag = c.agA,
) =>
  persistente<{ solicitar_diaria: string }>(
    p,
    ag,
    "select solicitar_diaria($1, $2, 'dia_inteiro', 'Fazenda Boa Vista, Sorriso-MT', 'Filmar a colheita da soja', $3)",
    [cli, data, sem],
  );
const saldo = (p: Cenario["pessoas"][keyof Cenario["pessoas"]], data = DATA) =>
  persistente<{ saldo_de_diarias: number }>(
    p,
    c.agA,
    "select saldo_de_diarias($1, $2)",
    [c.clientes.agroSul, data],
  ).then((r) => r[0].saldo_de_diarias);
const ver = (p: Cenario["pessoas"][keyof Cenario["pessoas"]], ag = c.agA) =>
  como(p, ag, (q) => q("select id from public.diarias"));

let d1: string;
let d2: string;
let d3: string;

describe("diária", () => {
  it("cliente pede e sai pelo contrato; a gestão é avisada", async () => {
    expect(await saldo(c.pessoas.clienteA)).toBe(2);
    d1 = (await pedir(c.pessoas.clienteA))[0].solicitar_diaria;
    const r = await db.query<{
      cobertura: string;
      contrato_item_id: string | null;
      solicitada_por_cliente: boolean;
    }>(
      "select cobertura, contrato_item_id, solicitada_por_cliente from public.diarias where id = $1",
      [d1],
    );
    expect(r.rows[0]).toMatchObject({
      cobertura: "contrato",
      solicitada_por_cliente: true,
    });
    expect(r.rows[0].contrato_item_id).toBeTruthy();
    const quem = (
      await db.query<{ pessoa_id: string }>(
        "select pessoa_id from notificacoes where tipo = 'diaria' and agencia_id = $1",
        [c.agA],
      )
    ).rows.map((x) => x.pessoa_id);
    expect(quem).toEqual(
      expect.arrayContaining([
        c.pessoas.donoA.id,
        c.pessoas.gestorA.id,
        c.pessoas.atendA.id,
      ]),
    );
    expect(quem).not.toContain(c.pessoas.designerA.id);
    expect(await saldo(c.pessoas.clienteA)).toBe(1);
  });

  it("o atendimento também pede; o saldo acaba e, sem saldo, é preciso escolher direto ou adicional", async () => {
    d2 = (await pedir(c.pessoas.atendA))[0].solicitar_diaria;
    expect(await saldo(c.pessoas.clienteA)).toBe(0);
    await expect(
      pedir(c.pessoas.clienteA, c.clientes.agroSul, "nenhuma"),
    ).rejects.toThrow(/SEM_SALDO/);
    d3 = (await pedir(c.pessoas.clienteA, c.clientes.agroSul, "adicional"))[0]
      .solicitar_diaria;
    const r = await db.query<{
      cobertura: string;
      contrato_item_id: string | null;
    }>("select cobertura, contrato_item_id from public.diarias where id = $1", [
      d3,
    ]);
    expect(r.rows[0]).toMatchObject({
      cobertura: "adicional",
      contrato_item_id: null,
    });
  });

  it("outro mês tem saldo novo (mensal)", async () => {
    expect(await saldo(c.pessoas.clienteA, "2099-04-10")).toBe(2);
  });

  it("recusa data passada, textos curtos, empresa sem acesso, designer, sem vínculo e anônimo", async () => {
    await recusa(() =>
      pedir(c.pessoas.clienteA, c.clientes.agroSul, "adicional", "2020-01-01"),
    );
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select solicitar_diaria($1, $2, 'dia_inteiro', 'x', 'curto', 'adicional')",
        [c.clientes.agroSul, DATA],
      ),
    );
    await recusa(() => pedir(c.pessoas.clienteA, c.clientes.aurora));
    await recusa(() => pedir(c.pessoas.designerA));
    await recusa(() => pedir(c.pessoas.semVinculo));
    await recusa(() =>
      como(null, null, (q) =>
        q(
          "select solicitar_diaria($1, $2, 'dia_inteiro', 'Local', 'Descrição', 'direto')",
          [c.clientes.agroSul, DATA],
        ),
      ),
    );
  });

  it("leitura: cliente da empresa e equipe do cliente veem; freela, outro cliente e outra agência não", async () => {
    for (const p of [
      c.pessoas.clienteA,
      c.pessoas.donoA,
      c.pessoas.atendA,
      c.pessoas.designerA,
    ])
      expect(await ver(p)).toHaveLength(3);
    expect(await ver(c.pessoas.freela)).toHaveLength(0);
    expect(await ver(c.pessoas.donoB, c.agB)).toHaveLength(0);
  });

  it("ninguém escreve direto nas tabelas", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into public.diarias (agencia_id, cliente_id, data, local, descricao, cobertura) values ($1, $2, '2099-05-01', 'Local', 'Descrição', 'direto')",
          [c.agA, c.clientes.agroSul],
        ),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update public.diarias set status = 'confirmada'"),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into public.diaria_despesas (agencia_id, diaria_id, categoria, descricao, valor) values ($1, $2, 'outros', 'x', 1)",
          [c.agA, d1],
        ),
      ),
    );
  });

  it("decisão: só quem tria; adicional exige valor; só transições válidas; o autor é avisado", async () => {
    const decidir = (
      p: Cenario["pessoas"][keyof Cenario["pessoas"]],
      id: string,
      novo: string,
      valor: number | null = null,
      ag = c.agA,
    ) =>
      persistente(p, ag, "select decidir_diaria($1, $2, $3, 'ok')", [
        id,
        novo,
        valor,
      ]);
    await recusa(() => decidir(c.pessoas.clienteA, d1, "confirmada"));
    await recusa(() => decidir(c.pessoas.designerA, d1, "confirmada"));
    await recusa(() => decidir(c.pessoas.donoB, d1, "confirmada", null, c.agB));
    await recusa(() => decidir(c.pessoas.atendA, d3, "confirmada")); // adicional sem valor
    await recusa(() => decidir(c.pessoas.atendA, d1, "realizada")); // ainda não confirmada
    await decidir(c.pessoas.atendA, d1, "confirmada");
    await decidir(c.pessoas.atendA, d3, "confirmada", 3500);
    const r = await db.query<{ status: string; valor: string | null }>(
      "select status, valor from public.diarias where id = $1",
      [d3],
    );
    expect(r.rows[0]).toMatchObject({ status: "confirmada", valor: "3500.00" });
    const avisos = await db.query(
      "select 1 from notificacoes where tipo = 'diaria' and pessoa_id = $1 and titulo like 'Diária de%'",
      [c.pessoas.clienteA.id],
    );
    expect(avisos.rowCount).toBeGreaterThanOrEqual(2);
    await recusa(() => decidir(c.pessoas.atendA, d1, "confirmada")); // já confirmada
    await decidir(c.pessoas.atendA, d2, "recusada");
  });

  it("despesas: só em diária confirmada/realizada; quem tria registra; só quem vê contratos lê; cliente nunca", async () => {
    const lancar = (
      p: Cenario["pessoas"][keyof Cenario["pessoas"]],
      diaria: string,
      valor = 180.5,
    ) =>
      persistente<{ registrar_despesa_diaria: string }>(
        p,
        c.agA,
        "select registrar_despesa_diaria($1, 'hospedagem', 'Hotel em Sorriso', $2)",
        [diaria, valor],
      );
    await recusa(() => lancar(c.pessoas.clienteA, d1));
    await recusa(() => lancar(c.pessoas.designerA, d1));
    await recusa(() => lancar(c.pessoas.atendA, d2)); // recusada
    await recusa(() => lancar(c.pessoas.atendA, d1, -5));
    const id = (await lancar(c.pessoas.atendA, d1))[0].registrar_despesa_diaria;
    await lancar(c.pessoas.gestorA, d1, 90);
    const ler = (p: Cenario["pessoas"][keyof Cenario["pessoas"]]) =>
      como(p, c.agA, (q) => q("select id from public.diaria_despesas"));
    expect(await ler(c.pessoas.atendA)).toHaveLength(2);
    expect(await ler(c.pessoas.donoA)).toHaveLength(2);
    expect(await ler(c.pessoas.clienteA)).toHaveLength(0);
    expect(await ler(c.pessoas.designerA)).toHaveLength(0);
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select remover_despesa_diaria($1)",
        [id],
      ),
    );
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select remover_despesa_diaria($1)",
      [id],
    );
    expect(await ler(c.pessoas.atendA)).toHaveLength(1);
  });

  it("cliente cancela só o que a agência ainda não decidiu", async () => {
    const nova = (
      await pedir(
        c.pessoas.clienteA,
        c.clientes.agroSul,
        "direto",
        "2099-06-10",
      )
    )[0].solicitar_diaria;
    await recusa(() =>
      persistente(c.pessoas.designerA, c.agA, "select cancelar_diaria($1)", [
        nova,
      ]),
    );
    await recusa(() =>
      persistente(c.pessoas.clienteA, c.agA, "select cancelar_diaria($1)", [
        d1,
      ]),
    ); // já confirmada
    await persistente(c.pessoas.clienteA, c.agA, "select cancelar_diaria($1)", [
      nova,
    ]);
    const r = await db.query(
      "select status from public.diarias where id = $1",
      [nova],
    );
    expect(r.rows[0]).toMatchObject({ status: "cancelada" });
  });
});

describe("diária: só com Audiovisual no contrato", () => {
  it("cliente sem Audiovisual não pede diária; a lista de clientes só traz quem tem", async () => {
    await recusa(() => pedir(c.pessoas.atendA, c.clientes.aurora));
    await expect(pedir(c.pessoas.atendA, c.clientes.aurora)).rejects.toThrow(
      /Audiovisual/,
    );
    const lista = (p: Cenario["pessoas"][keyof Cenario["pessoas"]]) =>
      como(p, c.agA, (q) =>
        q<{ clientes_com_audiovisual: string }>(
          "select clientes_com_audiovisual()",
        ),
      ).then((r) => r.map((x) => x.clientes_com_audiovisual));
    expect(await lista(c.pessoas.atendA)).toEqual([c.clientes.agroSul]);
    expect(await lista(c.pessoas.clienteA)).toEqual([c.clientes.agroSul]);
    expect(await lista(c.pessoas.semVinculo)).toEqual([]);
  });

  it("contrato só de peças (sem diária) ou encerrado não conta como Audiovisual", async () => {
    const peca = (
      await db.query<{ id: string }>(
        "select f.id from formatos f join servicos s on s.id = f.servico_id where f.agencia_id = $1 and s.medida = 'peca' limit 1",
        [c.agA],
      )
    ).rows[0].id;
    const contrato = (
      await db.query<{ id: string }>(
        "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Só posts', 'ativo', '2026-01-01') returning id",
        [c.agA, c.clientes.aurora],
      )
    ).rows[0].id;
    await db.query(
      "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, periodicidade) values ($1, $2, $3, 4, 'mensal')",
      [c.agA, contrato, peca],
    );
    await recusa(() => pedir(c.pessoas.atendA, c.clientes.aurora));
  });
});

describe("diária: despesas completas", () => {
  const pasta = () => `${c.agA}/diarias/${c.clientes.agroSul}/${d1}`;
  const foto = (nome: string) => `${pasta()}/${nome}`;
  const lancar = (
    p: Cenario["pessoas"][keyof Cenario["pessoas"]],
    args: unknown[],
  ) =>
    persistente<{ registrar_despesa_diaria: string }>(
      p,
      c.agA,
      "select registrar_despesa_diaria($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
      args,
    );
  const base = (over: Record<number, unknown> = {}) => {
    const a: unknown[] = [
      d1,
      "deslocamento",
      "Ida a Sorriso",
      320.4,
      foto("nota.jpg"),
      foto("antes.jpg"),
      foto("depois.jpg"),
      foto("extra.jpg"),
      -12.5456,
      -55.7108,
    ];
    for (const [i, v] of Object.entries(over)) a[Number(i)] = v;
    return a;
  };
  let id: string;

  it("deslocamento aceita as 3 fotos, a nota e a localização; novas categorias valem", async () => {
    id = (await lancar(c.pessoas.atendA, base()))[0].registrar_despesa_diaria;
    const r = await db.query(
      "select categoria, painel_antes_caminho, gps_latitude, gps_longitude from public.diaria_despesas where id = $1",
      [id],
    );
    expect(r.rows[0]).toMatchObject({
      categoria: "deslocamento",
      painel_antes_caminho: foto("antes.jpg"),
    });
    expect(Number(r.rows[0].gps_latitude)).toBeCloseTo(-12.5456, 4);
    await lancar(
      c.pessoas.atendA,
      base({
        1: "materiais",
        4: null,
        5: null,
        6: null,
        7: null,
        8: null,
        9: null,
      }),
    );
  });

  it("recusa foto de outra diária, painel fora de deslocamento, GPS pela metade e caminho torto", async () => {
    await recusa(() =>
      lancar(
        c.pessoas.atendA,
        base({ 4: `${c.agA}/diarias/${c.clientes.agroSul}/${d2}/nota.jpg` }),
      ),
    );
    await recusa(() =>
      lancar(c.pessoas.atendA, base({ 4: `${pasta()}/../x/nota.jpg` })),
    );
    await recusa(() =>
      lancar(c.pessoas.atendA, base({ 4: `${pasta()}/a/b.jpg` })),
    );
    await recusa(() => lancar(c.pessoas.atendA, base({ 1: "hospedagem" })));
    await recusa(() => lancar(c.pessoas.atendA, base({ 9: null })));
    await recusa(() => lancar(c.pessoas.atendA, base({ 8: 123 })));
    await recusa(() => lancar(c.pessoas.atendA, base({ 1: "invalida" })));
    await recusa(() => lancar(c.pessoas.clienteA, base()));
    await recusa(() => lancar(c.pessoas.designerA, base()));
  });

  it("edição: quem tria edita; cliente e designer não; categoria sem painel limpa as fotos", async () => {
    const editar = (
      p: Cenario["pessoas"][keyof Cenario["pessoas"]],
      args: unknown[],
    ) =>
      persistente(
        p,
        c.agA,
        "select editar_despesa_diaria($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        [id, ...args],
      );
    await recusa(() =>
      editar(c.pessoas.clienteA, [
        "deslocamento",
        "x y",
        1,
        null,
        null,
        null,
        null,
        null,
        null,
      ]),
    );
    await recusa(() =>
      editar(c.pessoas.designerA, [
        "deslocamento",
        "x y",
        1,
        null,
        null,
        null,
        null,
        null,
        null,
      ]),
    );
    await recusa(() =>
      editar(c.pessoas.atendA, [
        "hospedagem",
        "Hotel",
        1,
        null,
        foto("a.jpg"),
        null,
        null,
        null,
        null,
      ]),
    );
    await editar(c.pessoas.gestorA, [
      "hospedagem",
      "Hotel em Sorriso",
      410,
      foto("nota2.jpg"),
      null,
      null,
      null,
      null,
      null,
    ]);
    const r = await db.query(
      "select categoria, descricao, valor, comprovante_caminho, painel_antes_caminho, gps_latitude from public.diaria_despesas where id = $1",
      [id],
    );
    expect(r.rows[0]).toMatchObject({
      categoria: "hospedagem",
      descricao: "Hotel em Sorriso",
      comprovante_caminho: foto("nota2.jpg"),
      painel_antes_caminho: null,
      gps_latitude: null,
    });
    expect(Number(r.rows[0].valor)).toBe(410);
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select remover_despesa_diaria($1)",
      [id],
    );
    await recusa(() =>
      editar(c.pessoas.atendA, [
        "hospedagem",
        "Hotel",
        1,
        null,
        null,
        null,
        null,
        null,
        null,
      ]),
    );
  });

  it("fotos no Storage: só quem tria envia; só quem vê contratos lê; cliente e outra agência não", async () => {
    const enviar = (
      p: Cenario["pessoas"][keyof Cenario["pessoas"]],
      ag: string,
      nome: string,
    ) =>
      como(p, ag, (q) =>
        q(
          "insert into storage.objects (bucket_id, name) values ('arquivos', $1) returning id",
          [nome],
        ),
      );
    await expect(
      enviar(c.pessoas.atendA, c.agA, foto("up.jpg")),
    ).resolves.toHaveLength(1);
    await expect(
      enviar(c.pessoas.designerA, c.agA, foto("up2.jpg")),
    ).rejects.toThrow(/row-level security/);
    await expect(
      enviar(c.pessoas.clienteA, c.agA, foto("up3.jpg")),
    ).rejects.toThrow(/row-level security/);
    await expect(
      enviar(
        c.pessoas.atendA,
        c.agA,
        `${c.agA}/diarias/${c.clientes.clienteB}/${d1}/up4.jpg`,
      ),
    ).rejects.toThrow(/row-level security/);

    await db.query(
      "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
      [foto("lida.jpg")],
    );
    const ler = (p: Cenario["pessoas"][keyof Cenario["pessoas"]], ag = c.agA) =>
      como(p, ag, (q) =>
        q("select name from storage.objects where name like $1", [
          `%/diarias/%`,
        ]),
      );
    expect((await ler(c.pessoas.atendA)).length).toBeGreaterThan(0);
    expect((await ler(c.pessoas.donoA)).length).toBeGreaterThan(0);
    expect(await ler(c.pessoas.designerA)).toHaveLength(0);
    expect(await ler(c.pessoas.clienteA)).toHaveLength(0);
    expect(await ler(c.pessoas.donoB, c.agB)).toHaveLength(0);
  });
});
