/** CRM de leads: o comercial move o lead pelo funil; a proposta leva o lead até "ganho". */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
});
afterAll(() => t.encerrar());

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

const salvar = (
  p: P,
  empresa = "Fazenda Boa Vista",
  id: string | null = null,
) =>
  persistente<{ salvar_lead: string }>(
    p,
    c.agA,
    "select salvar_lead($1, $2, 'João', 'joao@boavista.example', '66999990000', 'site', null, 25000, 'Ligar para marcar reunião', '2099-01-10', null)",
    [id, empresa],
  ).then((r) => r[0].salvar_lead);
const etapa = (p: P, id: string, e: string, motivo: string | null = null) =>
  persistente(p, c.agA, "select mudar_etapa_lead($1, $2, $3)", [id, e, motivo]);
const estado = async (id: string) =>
  (
    await db.query(
      "select etapa, motivo_perda, cliente_id, responsavel_id from leads where id = $1",
      [id],
    )
  ).rows[0];

let lead: string;

describe("leads", () => {
  it("o comercial cadastra: entra em prospecção, com ele de responsável", async () => {
    lead = await salvar(c.pessoas.atendA);
    const e = await estado(lead);
    expect(e.etapa).toBe("prospeccao");
    expect(e.responsavel_id).not.toBeNull();
  });

  it("quem vê: dono, gestor e comercial; designer, cliente e outra agência não", async () => {
    const q = "select id from public.leads";
    expect((await como(c.pessoas.donoA, c.agA, (x) => x(q))).length).toBe(1);
    expect((await como(c.pessoas.atendA, c.agA, (x) => x(q))).length).toBe(1);
    expect((await como(c.pessoas.designerA, c.agA, (x) => x(q))).length).toBe(
      0,
    );
    expect((await como(c.pessoas.clienteA, c.agA, (x) => x(q))).length).toBe(0);
    expect((await como(c.pessoas.donoB, c.agB, (x) => x(q))).length).toBe(0);
  });

  it("recusa: designer, cliente e outra agência cadastram ou mexem", async () => {
    await recusa(() => salvar(c.pessoas.designerA, "Do designer"));
    await recusa(() => salvar(c.pessoas.clienteA, "Do cliente"));
    await recusa(() => etapa(c.pessoas.designerA, lead, "qualificacao"));
    await recusa(() =>
      persistente(c.pessoas.donoB, c.agB, "select excluir_lead($1)", [lead]),
    );
  });

  it("avança no funil; perdido exige motivo e dá para reabrir", async () => {
    await etapa(c.pessoas.atendA, lead, "qualificacao");
    expect((await estado(lead)).etapa).toBe("qualificacao");
    await recusa(() => etapa(c.pessoas.atendA, lead, "perdido"));
    await recusa(() => etapa(c.pessoas.atendA, lead, "perdido", "ok"));
    await etapa(c.pessoas.atendA, lead, "perdido", "Sem verba neste ano");
    expect(await estado(lead)).toMatchObject({
      etapa: "perdido",
      motivo_perda: "Sem verba neste ano",
    });
    await etapa(c.pessoas.atendA, lead, "reuniao");
    expect(await estado(lead)).toMatchObject({
      etapa: "reuniao",
      motivo_perda: null,
    });
    await recusa(() => etapa(c.pessoas.atendA, lead, "invalida"));
  });

  it("contato: entra no histórico e a próxima ação acompanha o último", async () => {
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select registrar_contato_lead($1, 'ligacao', 'Falei com o João, quer ver proposta', 'Enviar proposta', '2099-02-01')",
      [lead],
    );
    const l = await db.query(
      "select proxima_acao, proxima_acao_em::text from leads where id = $1",
      [lead],
    );
    expect(l.rows[0]).toMatchObject({
      proxima_acao: "Enviar proposta",
      proxima_acao_em: "2099-02-01",
    });
    const h = await como(c.pessoas.donoA, c.agA, (x) =>
      x("select resumo from public.lead_contatos"),
    );
    expect(h).toHaveLength(1);
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select registrar_contato_lead($1, 'ligacao', 'x', null, null)",
        [lead],
      ),
    );
  });

  it("a proposta nasce do lead: enviada leva a 'proposta', aprovada leva a 'ganho' com cliente", async () => {
    const proposta = (
      await persistente<{ salvar_proposta: string }>(
        c.pessoas.donoA,
        c.agA,
        "select salvar_proposta(null, null, 'Fazenda Boa Vista', null, null, null, 'Proposta Boa Vista', null, null, '2099-12-31', '{}'::jsonb, $1::jsonb)",
        [JSON.stringify([{ titulo: "Gestão de redes", valor_unitario: 1000 }])],
      )
    )[0].salvar_proposta;
    await persistente(
      c.pessoas.atendA,
      c.agA,
      "select ligar_proposta_ao_lead($1, $2)",
      [proposta, lead],
    );
    expect((await estado(lead)).etapa).toBe("proposta");
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_proposta($1, 'aprovada', null, null)",
      [proposta],
    );
    const e = await estado(lead);
    expect(e.etapa).toBe("ganho");
    expect(e.cliente_id).not.toBeNull();
    await recusa(() => etapa(c.pessoas.donoA, lead, "perdido", "Desistiu"));
    await recusa(() =>
      persistente(c.pessoas.donoA, c.agA, "select excluir_lead($1)", [lead]),
    );
  });

  it("liga a proposta a um lead depois de criada, troca e desliga", async () => {
    const a = await salvar(c.pessoas.donoA, "Lead A da proposta");
    const b = await salvar(c.pessoas.donoA, "Lead B da proposta");
    const proposta = (
      await persistente<{ salvar_proposta: string }>(
        c.pessoas.donoA,
        c.agA,
        "select salvar_proposta(null, null, 'Empresa Ligada', null, null, null, 'Proposta ligada', null, null, '2099-12-31', '{}'::jsonb, $1::jsonb)",
        [JSON.stringify([{ titulo: "Gestão de redes", valor_unitario: 1000 }])],
      )
    )[0].salvar_proposta;
    const ligar = (lead: string | null, quem = c.pessoas.donoA) =>
      persistente(quem, c.agA, "select ligar_proposta_ao_lead($1, $2)", [
        proposta,
        lead,
      ]);
    const doLead = async () =>
      (
        await db.query("select lead_id from propostas where id = $1", [
          proposta,
        ])
      ).rows[0].lead_id;

    await ligar(a);
    expect(await doLead()).toBe(a);
    expect((await estado(a)).etapa).toBe("proposta");
    await ligar(b);
    expect(await doLead()).toBe(b);
    await ligar(null);
    expect(await doLead()).toBeNull();
    // lead de outra agência não vale
    const deB = (
      await persistente<{ salvar_lead: string }>(
        c.pessoas.donoB,
        c.agB,
        "select salvar_lead(null, 'Lead da outra agência', null, null, null, 'site', null, null, null, null, null)",
      )
    )[0].salvar_lead;
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select ligar_proposta_ao_lead($1, $2)",
        [proposta, deB],
      ),
    );
  });

  it("ganho manual cria o cliente; excluir some da lista", async () => {
    const outro = await salvar(c.pessoas.gestorA, "Clínica Aurora");
    await etapa(c.pessoas.gestorA, outro, "ganho");
    const e = await estado(outro);
    expect(e.etapa).toBe("ganho");
    const cli = await db.query(
      "select nome, status from clientes where id = $1",
      [e.cliente_id],
    );
    expect(cli.rows[0]).toMatchObject({
      nome: "Clínica Aurora",
      status: "ativo",
    });

    const descartado = await salvar(c.pessoas.atendA, "Lead descartável");
    await persistente(c.pessoas.atendA, c.agA, "select excluir_lead($1)", [
      descartado,
    ]);
    const lista = await como(c.pessoas.donoA, c.agA, (x) =>
      x("select id from public.leads"),
    );
    expect(lista.map((r) => (r as { id: string }).id)).not.toContain(
      descartado,
    );
  });
});

describe("lead por indicação", () => {
  const por = (
    nome: string | null,
    tel: string | null,
    comissao: string | null,
  ) =>
    persistente(
      c.pessoas.atendA,
      c.agA,
      "select salvar_lead(null, 'Fazenda Indicada', null, null, null, 'indicacao', null, null, null, null, null, $1, $2, $3) as id",
      [nome, tel, comissao],
    );

  it("exige nome, telefone e a observação da comissão", async () => {
    await recusa(() => por(null, "66999990000", "sem comissão"));
    await recusa(() => por("Carlos", null, "sem comissão"));
    await recusa(() => por("Carlos", "123", "sem comissão"));
    await recusa(() => por("Carlos", "66999990000", null));
    const [r] = await por("Carlos", "(66) 99999-0000", "10% do 1º mês");
    const l = (
      await db.query(
        "select indicado_por_nome, indicado_por_telefone, indicacao_comissao from leads where id = $1",
        [(r as { id: string }).id],
      )
    ).rows[0];
    expect(l).toMatchObject({
      indicado_por_nome: "Carlos",
      indicacao_comissao: "10% do 1º mês",
    });
  });

  it("outras origens não guardam dados de indicação", async () => {
    const id = await salvar(c.pessoas.atendA, "Fazenda Site");
    const l = (
      await db.query("select indicado_por_nome from leads where id = $1", [id])
    ).rows[0];
    expect(l.indicado_por_nome).toBeNull();
  });
});
