/**
 * Serviços na proposta: o comercial sugere serviço novo, gestor e dono confirmam ou recusam,
 * e proposta com serviço pendente não pode ser aprovada.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, persistente } = t;
let c: Cenario;
const AMANHA = "2099-12-31";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  // O atendimento só vira "comercial" se puder editar propostas.
  await db.query(
    "update cargos set permissoes = array_append(permissoes, 'propostas.editar') where agencia_id = $1 and chave = 'atendimento' and not ('propostas.editar' = any(permissoes))",
    [c.agA],
  );
});
afterAll(() => t.encerrar());

type P = Cenario["pessoas"][keyof Cenario["pessoas"]];
const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

const sugerir = (p: P, nome: string, ag = c.agA) =>
  persistente<{ sugerir_servico: { tipo: string; id: string } }>(
    p,
    ag,
    "select sugerir_servico($1, 'peca', 'Descrição do serviço', array['Item 1', 'Item 2'], 900, 'mensal')",
    [nome],
  ).then((r) => r[0].sugerir_servico);

const salvarCom = (p: P, itens: unknown[]) =>
  persistente<{ salvar_proposta: string }>(
    p,
    c.agA,
    "select salvar_proposta(null, null, 'Fazenda Nova', null, null, null, 'Proposta com serviço novo', null, null, $1, '{}'::jsonb, $2::jsonb)",
    [AMANHA, JSON.stringify(itens)],
  ).then((r) => r[0].salvar_proposta);

describe("sugerir serviço", () => {
  it("o comercial (atendimento) sugere: fica pendente e não entra no catálogo", async () => {
    const r = await sugerir(c.pessoas.atendA, "Tour virtual 360");
    expect(r.tipo).toBe("sugestao");
    const s = await db.query(
      "select situacao from servicos_sugeridos where id = $1",
      [r.id],
    );
    expect(s.rows[0].situacao).toBe("pendente");
    const cat = await db.query(
      "select 1 from servicos where agencia_id = $1 and lower(nome) = 'tour virtual 360'",
      [c.agA],
    );
    expect(cat.rows).toHaveLength(0);
  });

  it("o gestor cria direto no catálogo, com descrição e valor padrão", async () => {
    const r = await sugerir(c.pessoas.gestorA, "Consultoria de marca");
    expect(r.tipo).toBe("servico");
    const s = await db.query(
      "select descricao, inclui, valor_padrao, periodicidade_padrao from servicos where id = $1",
      [r.id],
    );
    expect(s.rows[0]).toMatchObject({
      descricao: "Descrição do serviço",
      inclui: ["Item 1", "Item 2"],
      periodicidade_padrao: "mensal",
    });
    expect(Number(s.rows[0].valor_padrao)).toBe(900);
  });

  it("recusa: designer, cliente, outra agência; nome repetido ou já sugerido", async () => {
    await recusa(() => sugerir(c.pessoas.designerA, "Serviço do designer"));
    await recusa(() => sugerir(c.pessoas.clienteA, "Serviço do cliente"));
    await recusa(() => sugerir(c.pessoas.atendA, "tour virtual 360"));
    await recusa(() => sugerir(c.pessoas.atendA, "Consultoria de marca"));
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select sugerir_servico('X', 'peca', null, '{}', 0, 'mensal')",
      ),
    );
  });

  it("quem vê as sugestões: equipe com propostas ou configurações; designer e cliente não", async () => {
    const q = "select id from public.servicos_sugeridos";
    expect((await como(c.pessoas.atendA, c.agA, (x) => x(q))).length).toBe(1);
    expect((await como(c.pessoas.gestorA, c.agA, (x) => x(q))).length).toBe(1);
    expect((await como(c.pessoas.designerA, c.agA, (x) => x(q))).length).toBe(
      0,
    );
    expect((await como(c.pessoas.clienteA, c.agA, (x) => x(q))).length).toBe(0);
    expect((await como(c.pessoas.donoB, c.agB, (x) => x(q))).length).toBe(0);
  });
});

describe("proposta com serviço pendente", () => {
  let sugestao: string;
  let proposta: string;

  it("o item aponta para a sugestão; sugestão inexistente é recusada", async () => {
    sugestao = (
      await db.query<{ id: string }>(
        "select id from servicos_sugeridos where agencia_id = $1 and situacao = 'pendente'",
        [c.agA],
      )
    ).rows[0].id;
    proposta = await salvarCom(c.pessoas.atendA, [
      {
        titulo: "Tour virtual 360",
        sugestao_id: sugestao,
        quantidade: 1,
        periodicidade: "avulso",
        valor_unitario: 900,
      },
    ]);
    const i = await db.query(
      "select sugestao_id, servico_id from proposta_itens where proposta_id = $1",
      [proposta],
    );
    expect(i.rows[0]).toMatchObject({
      sugestao_id: sugestao,
      servico_id: null,
    });
    await recusa(() =>
      salvarCom(c.pessoas.atendA, [
        {
          titulo: "Serviço fantasma",
          sugestao_id: "00000000-0000-0000-0000-000000000000",
        },
      ]),
    );
  });

  it("a proposta não pode ser aprovada enquanto o serviço está pendente", async () => {
    await recusa(() =>
      persistente(
        c.pessoas.donoA,
        c.agA,
        "select decidir_proposta($1, 'aprovada', null, null)",
        [proposta],
      ),
    );
  });

  it("duplicar mantém o vínculo com a sugestão pendente", async () => {
    const r = await persistente<{ duplicar_proposta: string }>(
      c.pessoas.atendA,
      c.agA,
      "select duplicar_proposta($1, 'Outra Fazenda')",
      [proposta],
    );
    const i = await db.query(
      "select sugestao_id from proposta_itens where proposta_id = $1",
      [r[0].duplicar_proposta],
    );
    expect(i.rows[0].sugestao_id).toBe(sugestao);
  });

  it("só gestor e dono decidem; o atendimento não", async () => {
    await recusa(() =>
      persistente(
        c.pessoas.atendA,
        c.agA,
        "select decidir_servico_sugerido($1, 'confirmado', null)",
        [sugestao],
      ),
    );
    await recusa(() =>
      persistente(
        c.pessoas.donoB,
        c.agB,
        "select decidir_servico_sugerido($1, 'confirmado', null)",
        [sugestao],
      ),
    );
  });

  it("confirmar cria o serviço, religa os itens e libera a aprovação", async () => {
    const r = await persistente<{ decidir_servico_sugerido: string }>(
      c.pessoas.gestorA,
      c.agA,
      "select decidir_servico_sugerido($1, 'confirmado', null)",
      [sugestao],
    );
    const servico = r[0].decidir_servico_sugerido;
    const i = await db.query(
      "select servico_id, sugestao_id from proposta_itens where proposta_id = $1",
      [proposta],
    );
    expect(i.rows[0]).toMatchObject({ servico_id: servico, sugestao_id: null });
    const s = await db.query(
      "select nome, inclui from servicos where id = $1",
      [servico],
    );
    expect(s.rows[0].nome).toBe("Tour virtual 360");
    await recusa(() =>
      persistente(
        c.pessoas.gestorA,
        c.agA,
        "select decidir_servico_sugerido($1, 'recusado', null)",
        [sugestao],
      ),
    );
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_proposta($1, 'aprovada', null, null)",
      [proposta],
    );
  });

  it("recusar solta o item (vira texto livre) e libera a aprovação", async () => {
    const outro = (await sugerir(c.pessoas.atendA, "Serviço a recusar")).id;
    const p = await salvarCom(c.pessoas.atendA, [
      { titulo: "Serviço a recusar", sugestao_id: outro, valor_unitario: 100 },
    ]);
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_servico_sugerido($1, 'recusado', 'Já temos algo parecido')",
      [outro],
    );
    const i = await db.query(
      "select servico_id, sugestao_id from proposta_itens where proposta_id = $1",
      [p],
    );
    expect(i.rows[0]).toMatchObject({ servico_id: null, sugestao_id: null });
    const g = await db.query(
      "select situacao, motivo_recusa from servicos_sugeridos where id = $1",
      [outro],
    );
    expect(g.rows[0]).toMatchObject({
      situacao: "recusado",
      motivo_recusa: "Já temos algo parecido",
    });
    await persistente(
      c.pessoas.donoA,
      c.agA,
      "select decidir_proposta($1, 'aprovada', null, null)",
      [p],
    );
  });
});
