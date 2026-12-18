/**
 * Propostas: criar e editar, enviar, aprovar (vira cliente e contrato em rascunho) e recusar.
 * Só a equipe com "propostas.editar" enxerga e mexe; o cliente e outras agências nunca.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
let formato: string;
let servico: string;
const AMANHA = "2099-12-31";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const f = (
    await db.query<{ id: string; servico_id: string }>(
      "select f.id, f.servico_id from formatos f join servicos s on s.id = f.servico_id where f.agencia_id = $1 and s.medida = 'peca' limit 1",
      [c.agA],
    )
  ).rows[0];
  formato = f.id;
  servico = (
    await db.query<{ id: string }>(
      "select id from servicos where agencia_id = $1 and medida = 'diaria' limit 1",
      [c.agA],
    )
  ).rows[0].id;
});
afterAll(() => t.encerrar());

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

const itens = () =>
  JSON.stringify([
    {
      titulo: "Posts de feed",
      formato_id: formato,
      quantidade: 12,
      periodicidade: "mensal",
      valor_unitario: 150,
    },
    {
      titulo: "Diária de filmagem",
      servico_id: servico,
      quantidade: 2,
      periodicidade: "vigencia",
      valor_unitario: 1800,
    },
    {
      titulo: "Reunião de alinhamento",
      quantidade: 1,
      periodicidade: "avulso",
      valor_unitario: 0,
    },
  ]);

const salvar = (
  p: P,
  over: Partial<{
    id: string | null;
    cliente: string | null;
    prospecto: string | null;
    titulo: string;
    validade: string | null;
    itens: string;
  }> = {},
) =>
  persistente<{ salvar_proposta: string }>(
    p,
    c.agA,
    "select salvar_proposta($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb)",
    [
      over.id ?? null,
      over.cliente ?? null,
      over.prospecto === undefined ? "Fazenda Santa Luzia" : over.prospecto,
      "Maria Souza",
      "maria@santaluzia.example",
      "66999990000",
      over.titulo ?? "Marketing e filmagem 2099",
      "Proposta para o ano.",
      "Pagamento até o dia 10.",
      over.validade === undefined ? AMANHA : over.validade,
      JSON.stringify({ avista: { ativo: true, detalhe: "10% de desconto" } }),
      over.itens ?? itens(),
    ],
  ).then((r) => r[0].salvar_proposta);

const ver = (p: P, ag = c.agA, sql = "select id from public.propostas") =>
  como(p, ag, (q) => q(sql));

let p1: string;

describe("proposta", () => {
  it("dono cria para um prospecto; fica em rascunho, numerada, com os itens", async () => {
    p1 = await salvar(c.pessoas.donoA);
    const r = await db.query(
      "select numero, status, prospecto_nome, cliente_id from public.propostas where id = $1",
      [p1],
    );
    expect(r.rows[0]).toMatchObject({
      numero: 1,
      status: "rascunho",
      prospecto_nome: "Fazenda Santa Luzia",
      cliente_id: null,
    });
    const i = await db.query(
      "select count(*)::int as n from public.proposta_itens where proposta_id = $1 and excluido_em is null",
      [p1],
    );
    expect(i.rows[0].n).toBe(3);
    const p2 = await salvar(c.pessoas.gestorA, { titulo: "Segunda proposta" });
    const r2 = await db.query(
      "select numero from public.propostas where id = $1",
      [p2],
    );
    expect(r2.rows[0].numero).toBe(2);
  });

  it("quem vê: dono e gestor; designer, atendimento, cliente e outra agência não", async () => {
    expect(await ver(c.pessoas.donoA)).toHaveLength(2);
    expect(await ver(c.pessoas.gestorA)).toHaveLength(2);
    expect(await ver(c.pessoas.designerA)).toHaveLength(0);
    expect(await ver(c.pessoas.clienteA)).toHaveLength(0);
    expect(await ver(c.pessoas.freela)).toHaveLength(0);
    expect(await ver(c.pessoas.donoB, c.agB)).toHaveLength(0);
    expect(
      await ver(c.pessoas.donoA, c.agA, "select id from public.proposta_itens"),
    ).toHaveLength(6);
    expect(
      await ver(
        c.pessoas.designerA,
        c.agA,
        "select id from public.proposta_itens",
      ),
    ).toHaveLength(0);
  });

  it("quem não tem permissão não cria; dados ruins são recusados", async () => {
    await recusa(() => salvar(c.pessoas.designerA));
    await recusa(() => salvar(c.pessoas.clienteA));
    await recusa(() => salvar(c.pessoas.semVinculo));
    await recusa(() => salvar(c.pessoas.donoA, { prospecto: null }));
    await recusa(() => salvar(c.pessoas.donoA, { titulo: "x" }));
    await recusa(() =>
      salvar(c.pessoas.donoA, { itens: JSON.stringify([{ titulo: "x" }]) }),
    );
    await recusa(() =>
      salvar(c.pessoas.donoA, {
        itens: JSON.stringify([{ titulo: "Item", quantidade: 0 }]),
      }),
    );
    await recusa(() =>
      salvar(c.pessoas.donoA, {
        itens: JSON.stringify([{ titulo: "Item", periodicidade: "anual" }]),
      }),
    );
    await recusa(() =>
      salvar(c.pessoas.donoA, {
        itens: JSON.stringify([
          {
            titulo: "Item",
            formato_id: "00000000-0000-4000-8000-000000000000",
          },
        ]),
      }),
    );
    await recusa(() => salvar(c.pessoas.donoA, { itens: "{}" }));
  });

  it("ninguém escreve direto nas tabelas", async () => {
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into public.propostas (agencia_id, titulo, prospecto_nome) values ($1, 'Direta', 'Empresa X')",
          [c.agA],
        ),
      ),
    );
    await recusa(() =>
      como(c.pessoas.donoA, c.agA, (q) =>
        q("update public.propostas set status = 'aprovada'"),
      ),
    );
  });

  it("enviar exige serviço e validade futura", async () => {
    const vazia = await salvar(c.pessoas.donoA, {
      itens: "[]",
      titulo: "Vazia",
    });
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select mudar_status_proposta($1, 'enviada')",
        [vazia],
      ),
    );
    const semValidade = await salvar(c.pessoas.donoA, {
      validade: null,
      titulo: "Sem validade",
    });
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select mudar_status_proposta($1, 'enviada')",
        [semValidade],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select mudar_status_proposta($1, 'enviada')",
        [p1],
      ),
    );
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select mudar_status_proposta($1, 'enviada')",
      [p1],
    );
    const r = await db.query(
      "select status, enviada_em from public.propostas where id = $1",
      [p1],
    );
    expect(r.rows[0].status).toBe("enviada");
    expect(r.rows[0].enviada_em).toBeTruthy();
  });

  it("proposta enviada ainda pode ser editada; os itens são substituídos", async () => {
    await salvar(c.pessoas.gestorA, {
      id: p1,
      itens: JSON.stringify([
        {
          titulo: "Só um serviço",
          formato_id: formato,
          quantidade: 4,
          periodicidade: "mensal",
          valor_unitario: 200,
        },
      ]),
    });
    const r = await db.query(
      "select count(*)::int as n from public.proposta_itens where proposta_id = $1 and excluido_em is null",
      [p1],
    );
    expect(r.rows[0].n).toBe(1);
    await salvar(c.pessoas.donoA, { id: p1 }); // volta aos 3 itens
  });

  it("aprovar: o prospecto vira cliente e nasce um contrato em rascunho com a franquia", async () => {
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, null)",
        [p1],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, null)",
        [p1],
      ),
    );
    const r = (
      await persistente<{
        decidir_proposta: { cliente_id: string; contrato_id: string };
      }>(
        c.pessoas.gestorA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, '2099-01-01')",
        [p1],
      )
    )[0].decidir_proposta;
    const cli = await db.query(
      "select nome, status from public.clientes where id = $1",
      [r.cliente_id],
    );
    expect(cli.rows[0]).toMatchObject({
      nome: "Fazenda Santa Luzia",
      status: "ativo",
    });
    const contato = await db.query(
      "select nome, email from public.contatos where cliente_id = $1",
      [r.cliente_id],
    );
    expect(contato.rows[0]).toMatchObject({
      nome: "Maria Souza",
      email: "maria@santaluzia.example",
    });
    const ct = await db.query(
      "select status, proposta_id, valor_mensal, modelo_cobranca, vigencia_inicio::text as inicio from public.contratos where id = $1",
      [r.contrato_id],
    );
    expect(ct.rows[0]).toMatchObject({
      status: "rascunho",
      proposta_id: p1,
      modelo_cobranca: "mensal",
      inicio: "2099-01-01",
    });
    expect(Number(ct.rows[0].valor_mensal)).toBe(1800); // 12 × 150
    const ci = await db.query(
      "select count(*)::int as n from public.contrato_itens where contrato_id = $1",
      [r.contrato_id],
    );
    expect(ci.rows[0].n).toBe(2); // o item sem formato/serviço fica só no texto
    const p = await db.query(
      "select status, cliente_id, contrato_id from public.propostas where id = $1",
      [p1],
    );
    expect(p.rows[0]).toMatchObject({
      status: "aprovada",
      cliente_id: r.cliente_id,
      contrato_id: r.contrato_id,
    });
  });

  it("depois de decidida: não decide de novo, não edita, não exclui", async () => {
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select decidir_proposta($1, 'recusada', 'x', null)",
        [p1],
      ),
    );
    await recusa(() => salvar(c.pessoas.donoA, { id: p1 }));
    // aprovada: quem edita propostas mas não é dono não exclui; o dono exclui (exclusão lógica)
    await recusa(() =>
      persistente(c.pessoas.gestorA, c.agA, "select excluir_proposta($1)", [
        p1,
      ]),
    );
    await recusa(() =>
      persistente(c.pessoas.donoB, c.agB, "select excluir_proposta($1)", [p1]),
    );
    await persistente(c.pessoas.donoA, c.agA, "select excluir_proposta($1)", [
      p1,
    ]);
    const apos = await db.query<{ excluido: boolean; contrato: string | null }>(
      "select excluido_em is not null as excluido, contrato_id as contrato from public.propostas where id = $1",
      [p1],
    );
    expect(apos.rows[0].excluido).toBe(true);
    expect(apos.rows[0].contrato).toBeTruthy(); // o contrato criado continua
    await recusa(() =>
      persistente(c.pessoas.donoA, c.agA, "select excluir_proposta($1)", [p1]),
    ); // já excluída
  });

  it("cliente que já existe como prospecto passa a ativo ao aprovar", async () => {
    const prospect = (
      await db.query<{ id: string }>(
        "insert into public.clientes (agencia_id, nome, status) values ($1, 'Lead antigo', 'prospect') returning id",
        [c.agA],
      )
    ).rows[0].id;
    const p = await salvar(c.pessoas.donoA, {
      cliente: prospect,
      prospecto: null,
      titulo: "Para o lead",
    });
    const r = (
      await persistente<{ decidir_proposta: { cliente_id: string } }>(
        c.pessoas.donoA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, null)",
        [p],
      )
    )[0].decidir_proposta;
    expect(r.cliente_id).toBe(prospect);
    const cli = await db.query(
      "select status from public.clientes where id = $1",
      [prospect],
    );
    expect(cli.rows[0].status).toBe("ativo");
  });

  it("recusar guarda o motivo e não cria cliente nem contrato; vencida não pode ser aprovada", async () => {
    const antes = await db.query(
      "select count(*)::int as n from public.clientes where agencia_id = $1",
      [c.agA],
    );
    const rec = await salvar(c.pessoas.donoA, {
      titulo: "Vai recusar",
      prospecto: "Empresa Recusa",
    });
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_proposta($1, 'recusada', 'Achou caro', null)",
      [rec],
    );
    const r = await db.query(
      "select status, motivo_recusa, contrato_id from public.propostas where id = $1",
      [rec],
    );
    expect(r.rows[0]).toMatchObject({
      status: "recusada",
      motivo_recusa: "Achou caro",
      contrato_id: null,
    });
    const depois = await db.query(
      "select count(*)::int as n from public.clientes where agencia_id = $1",
      [c.agA],
    );
    expect(depois.rows[0].n).toBe(antes.rows[0].n);

    const velha = await salvar(c.pessoas.donoA, {
      titulo: "Velha",
      prospecto: "Empresa Velha",
    });
    await db.query(
      "update public.propostas set validade_ate = '2020-01-01' where id = $1",
      [velha],
    );
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, null)",
        [velha],
      ),
    );
  });

  it("excluir é lógico e some da lista; outra agência não mexe", async () => {
    const x = await salvar(c.pessoas.donoA, {
      titulo: "Para excluir",
      prospecto: "Empresa Excluir",
    });
    await recusa(() =>
      persistente(c.pessoas.donoB, c.agB, "select excluir_proposta($1)", [x]),
    );
    await recusa(() =>
      persistente(c.pessoas.designerA, c.agA, "select excluir_proposta($1)", [
        x,
      ]),
    );
    await persistente(c.pessoas.donoA, c.agA, "select excluir_proposta($1)", [
      x,
    ]);
    const r = await db.query(
      "select excluido_em from public.propostas where id = $1",
      [x],
    );
    expect(r.rows[0].excluido_em).toBeTruthy();
    expect(
      await ver(
        c.pessoas.donoA,
        c.agA,
        `select id from public.propostas where id = '${x}'`,
      ),
    ).toHaveLength(0);
  });
});

describe("proposta: status, duplicar e link público", () => {
  let x: string;

  const base = { titulo: "Fluxo de status", prospecto: "Empresa Fluxo" };

  it("muda entre rascunho, aguardando, enviada e em alteração; recusada pode ser reaberta", async () => {
    x = await salvar(c.pessoas.donoA, {
      titulo: "Fluxo de status",
      prospecto: "Empresa Fluxo",
    });
    const status = (s: string) =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select mudar_status_proposta($1, $2)",
        [x, s],
      );
    const atual = async () =>
      (await db.query("select status from public.propostas where id = $1", [x]))
        .rows[0].status;
    await status("aguardando");
    expect(await atual()).toBe("aguardando");
    await status("enviada");
    await status("em_alteracao");
    expect(await atual()).toBe("em_alteracao");
    await recusa(() => status("aprovada"));
    await recusa(() => status("qualquer"));
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select mudar_status_proposta($1, 'enviada')",
        [x],
      ),
    );
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_proposta($1, 'recusada', 'Sem verba', null)",
      [x],
    );
    await recusa(() => salvar(c.pessoas.donoA, { id: x, ...base })); // recusada não edita
    await status("rascunho"); // reabre
    const r = await db.query(
      "select status, motivo_recusa, decidida_em from public.propostas where id = $1",
      [x],
    );
    expect(r.rows[0]).toMatchObject({
      status: "rascunho",
      motivo_recusa: null,
      decidida_em: null,
    });
    await salvar(c.pessoas.donoA, { id: x, ...base }); // volta a editar
  });

  it("duplicar cria um rascunho novo com os mesmos serviços para outra empresa", async () => {
    const nova = (
      await persistente<{ duplicar_proposta: string }>(
        c.pessoas.gestorA,
        c.agA,
        "select duplicar_proposta($1, 'Empresa Cópia')",
        [x],
      )
    )[0].duplicar_proposta;
    const r = await db.query(
      "select status, prospecto_nome, slug, (select count(*)::int from public.proposta_itens i where i.proposta_id = p.id and i.excluido_em is null) as itens from public.propostas p where id = $1",
      [nova],
    );
    expect(r.rows[0]).toMatchObject({
      status: "rascunho",
      prospecto_nome: "Empresa Cópia",
      itens: 3,
    });
    expect(r.rows[0].slug).toMatch(/^empresa-copia-[a-f0-9]{8}$/);
    await recusa(() =>
      persistente(
        c.pessoas.designerA,
        c.agA,
        "select duplicar_proposta($1, 'X Y')",
        [x],
      ),
    );
    await recusa(() =>
      persistente(c.pessoas.donoA, c.agA, "select duplicar_proposta($1, '')", [
        x,
      ]),
    );
  });

  it("link público: anônimo lê só o que não é rascunho, sem dados internos", async () => {
    const slug = (
      await db.query<{ slug: string }>(
        "select slug from public.propostas where id = $1",
        [x],
      )
    ).rows[0].slug;
    const ler = (s: string) =>
      como(null, null, (q) =>
        q<{ proposta_publica: Record<string, unknown> | null }>(
          "select proposta_publica($1)",
          [s],
        ),
      ).then((r) => r[0].proposta_publica);
    expect(await ler(slug)).toBeNull(); // rascunho
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select mudar_status_proposta($1, 'enviada')",
      [x],
    );
    const pub = await ler(slug);
    expect(pub).toMatchObject({
      titulo: "Fluxo de status",
      destinatario: "Empresa Fluxo",
      status: "enviada",
    });
    expect((pub?.itens as unknown[]).length).toBe(3);
    const texto = JSON.stringify(pub);
    expect(texto).not.toContain("maria@santaluzia.example"); // contato
    expect(texto).not.toContain("prospecto_nome");
    expect(await ler("nao-existe-12345678")).toBeNull();
    // excluída some do link
    await persistente(c.pessoas.donoA, c.agA, "select excluir_proposta($1)", [
      x,
    ]);
    expect(await ler(slug)).toBeNull();
  });

  it("proposta já aprovada sem contrato (trazida de outro sistema) gera cliente e contrato uma vez", async () => {
    const x = await salvar(c.pessoas.donoA, {
      prospecto: "Empresa Histórico",
      titulo: "Histórico aprovado",
    });
    await db.query(
      "update public.propostas set status = 'aprovada', decidida_em = now() where id = $1",
      [x],
    );
    await recusa(() =>
      persistente(
        c.pessoas.clienteA,
        c.agA,
        "select gerar_contrato_da_proposta($1, null)",
        [x],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.donoB,
        c.agB,
        "select gerar_contrato_da_proposta($1, null)",
        [x],
      ),
    );
    const r = (
      await persistente<{
        gerar_contrato_da_proposta: { cliente_id: string; contrato_id: string };
      }>(
        c.pessoas.gestorA,
        c.agA,
        "select gerar_contrato_da_proposta($1, '2099-02-01')",
        [x],
      )
    )[0].gerar_contrato_da_proposta;
    const cli = await db.query(
      "select nome, status from public.clientes where id = $1",
      [r.cliente_id],
    );
    expect(cli.rows[0]).toMatchObject({
      nome: "Empresa Histórico",
      status: "ativo",
    });
    const ct = await db.query(
      "select status, proposta_id from public.contratos where id = $1",
      [r.contrato_id],
    );
    expect(ct.rows[0]).toMatchObject({ status: "rascunho", proposta_id: x });
    const p = await db.query(
      "select contrato_id, cliente_id, status from public.propostas where id = $1",
      [x],
    );
    expect(p.rows[0]).toMatchObject({
      contrato_id: r.contrato_id,
      cliente_id: r.cliente_id,
      status: "aprovada",
    });
    await recusa(() =>
      persistente(
        c.pessoas.gestorA,
        c.agA,
        "select gerar_contrato_da_proposta($1, null)",
        [x],
      ),
    );
    // proposta que não está aprovada não gera contrato por aqui
    const y = await salvar(c.pessoas.donoA, { titulo: "Ainda rascunho" });
    await recusa(() =>
      persistente(
        c.pessoas.gestorA,
        c.agA,
        "select gerar_contrato_da_proposta($1, null)",
        [y],
      ),
    );
  });
});
