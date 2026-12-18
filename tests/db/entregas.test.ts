/**
 * O que cada etapa entrega: briefing preenchido (atendimento), conteúdo escrito (redator ou
 * gestão) e arquivo enviado (design, edição, animação). A etapa só conclui quando entrega.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste, type Consulta } from "./banco-teste";
import { criarCenario, type Cenario, type Pessoa } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar } = t;
let c: Cenario;
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  const um = async <T>(sql: string, p: unknown[]) =>
    (await db.query(sql, p)).rows[0] as T;
  fPost = (
    await um<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = 'Post de feed'",
      [c.agA],
    )
  ).id;
  contrato = (
    await um<{ id: string }>(
      "insert into contratos (agencia_id, cliente_id, titulo, status, vigencia_inicio) values ($1, $2, 'Social 2026', 'ativo', '2026-10-01') returning id",
      [c.agA, c.clientes.agroSul],
    )
  ).id;
  await db.query(
    "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 20, 'pedir_autorizacao')",
    [c.agA, contrato, fPost],
  );
});
afterAll(() => t.encerrar());

const eu = (p: Pessoa) =>
  db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub: p.id,
      email: p.email,
      role: "authenticated",
      agencia_id: c.agA,
    }),
  ]);

async function umPost(q: Consulta) {
  const [p] = await q<{ id: string }>(
    "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Post') returning id",
    [c.agA, c.clientes.agroSul],
  );
  await q("select triar_pedido($1, $2, $3::jsonb)", [
    p.id,
    contrato,
    JSON.stringify([
      { formato_id: fPost, quantidade: 1, data_publicacao: "2026-12-18" },
    ]),
  ]);
  const [peca] = await q<{ id: string }>(
    "select id from pecas where pedido_id = $1",
    [p.id],
  );
  const tarefa = async (ordem: number) =>
    (
      await q<{ id: string }>(
        "select id from tarefas where peca_id = $1 and ordem = $2",
        [peca.id, ordem],
      )
    )[0].id;
  const concluir = async (...ordens: number[]) => {
    for (const o of ordens)
      await q("select concluir_tarefa($1)", [await tarefa(o)]);
  };
  const briefing = (campos: Record<string, string>) =>
    q("select salvar_briefing($1, $2::jsonb)", [
      peca.id,
      JSON.stringify(campos),
    ]);
  const versao = (nome = "arte.png") =>
    q<{ id: string }>(
      "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, $3, $4) returning id",
      [
        c.agA,
        peca.id,
        nome,
        `${c.agA}/pecas/${c.clientes.agroSul}/${peca.id}/${randomUUID()}.png`,
      ],
    );
  return { peca: peca.id, tarefa, concluir, briefing, versao };
}
const BRIEFING = {
  objetivo: "Divulgar o lançamento",
  mensagem_principal: "Plantio com mais produtividade",
};

describe("o padrão da agência", () => {
  it("briefing, conteúdo e as etapas de arquivo já nascem com a entrega certa", async () => {
    const r = await db.query<{ titulo: string; entrega: string }>(
      `select ft.titulo, ft.entrega from formato_tarefas ft join formatos f on f.id = ft.formato_id
       where f.agencia_id = $1 and f.nome = 'Post de feed' and ft.excluido_em is null order by ft.ordem`,
      [c.agA],
    );
    expect(r.rows.map((x) => `${x.titulo}:${x.entrega}`)).toEqual([
      "Briefing:briefing",
      "Conteúdo:conteudo",
      "Aprovação interna:nenhuma",
      "Design:arquivo",
      "Aprovação interna:nenhuma",
      "Aprovação do cliente:nenhuma",
      "Agendamento:nenhuma",
    ]);
    const motion = await db.query<{ titulo: string; entrega: string }>(
      `select ft.titulo from formato_tarefas ft join formatos f on f.id = ft.formato_id
       where f.agencia_id = $1 and f.nome in ('Reels', 'Motion') and ft.entrega = 'arquivo'`,
      [c.agA],
    );
    expect(motion.rows.map((x) => x.titulo).sort()).toEqual([
      "Animação",
      "Design",
      "Edição",
    ]);
  });

  it("só tarefa de trabalho entrega algo", async () => {
    await t.isolado(async () => {
      await expect(
        db.query(
          "update formato_tarefas set entrega = 'arquivo' where tipo = 'aprovacao_cliente'",
        ),
      ).rejects.toThrow(/formato_tarefas_entrega_so_trabalho/);
    });
  });
});

describe("briefing", () => {
  it("a etapa de briefing só conclui com objetivo e mensagem principal", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(t.isolado(() => x.concluir(1))).rejects.toThrow(
        /Preencha o briefing/,
      );
      await x.briefing({ objetivo: "Divulgar o lançamento" });
      await expect(t.isolado(() => x.concluir(1))).rejects.toThrow(
        /Preencha o briefing/,
      );
      await x.briefing({
        ...BRIEFING,
        publico: "Produtores de soja",
        observacoes: "Cliente quer tom técnico",
      });
      await x.concluir(1);
      const [b] = await q<Record<string, string>>(
        "select * from peca_briefings",
      );
      expect(b).toMatchObject({
        objetivo: "Divulgar o lançamento",
        publico: "Produtores de soja",
        observacoes: "Cliente quer tom técnico",
      });
    });
  });

  it("só grava os campos enviados; texto vazio apaga o campo", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.briefing({ ...BRIEFING, publico: "Produtores" });
      await x.briefing({ publico: "  " });
      const [b] = await q<{ objetivo: string; publico: string | null }>(
        "select objetivo, publico from peca_briefings",
      );
      expect(b).toEqual({ objetivo: "Divulgar o lançamento", publico: null });
    });
  });

  it("briefing guarda headline, texto do card e chamada para ação (opcional); só o atendimento edita", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.briefing({
        ...BRIEFING,
        headline: "Plantio sem pressa",
        texto_card: "Condições especiais até sexta",
      });
      const [b] = await q<{
        headline: string;
        texto_card: string;
        chamada_acao: string | null;
      }>("select headline, texto_card, chamada_acao from peca_briefings");
      expect(b).toEqual({
        headline: "Plantio sem pressa",
        texto_card: "Condições especiais até sexta",
        chamada_acao: null,
      });
      await eu(c.pessoas.designerA);
      await expect(
        t.isolado(() => x.briefing({ headline: "Outra" })),
      ).rejects.toThrow(/preenchido pelo atendimento/);
    });
  });

  it("designer lê o briefing, mas não o edita; quem não atende o cliente nem vê", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.briefing(BRIEFING);
      await eu(c.pessoas.designerA);
      expect(await q("select 1 from peca_briefings")).toHaveLength(1);
      await expect(
        t.isolado(() => x.briefing({ objetivo: "Outro objetivo" })),
      ).rejects.toThrow(/preenchido pelo atendimento/);
      await expect(
        t.isolado(() => x.briefing({ conteudo: "Texto" })),
      ).rejects.toThrow(/etapa de conteúdo/);
      await eu(c.pessoas.freela);
      expect(await q("select 1 from peca_briefings")).toHaveLength(0);
      await expect(t.isolado(() => x.briefing(BRIEFING))).rejects.toThrow(
        /Peça não encontrada/,
      );
    });
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from peca_briefings"),
    ).toBe(0);
  });

  it("campo desconhecido, texto longo e peça cancelada são recusados", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(
        t.isolado(() => x.briefing({ inventado: "x" })),
      ).rejects.toThrow(/Campo desconhecido/);
      await expect(
        t.isolado(() => x.briefing({ objetivo: "x".repeat(3001) })),
      ).rejects.toThrow(/longo demais/);
      await q("select cancelar_peca($1)", [x.peca]);
      await expect(t.isolado(() => x.briefing(BRIEFING))).rejects.toThrow(
        /encerrada/,
      );
    });
  });
});

describe("conteúdo", () => {
  it("só conclui com o texto escrito, por quem tem a etapa de conteúdo ou a gestão", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.briefing(BRIEFING);
      await x.concluir(1);
      await expect(t.isolado(() => x.concluir(2))).rejects.toThrow(
        /Escreva o conteúdo/,
      );
      await eu(c.pessoas.atendA);
      await expect(
        t.isolado(() => x.briefing({ conteudo: "Legenda pronta" })),
      ).rejects.toThrow(/etapa de conteúdo/);
      await eu(c.pessoas.gestorA);
      await x.briefing({ conteudo: "Legenda pronta para publicar" });
      await x.concluir(2);
    });
  });
});

describe("arquivo (design, edição, animação)", () => {
  async function ateODesign(q: Consulta) {
    const x = await umPost(q);
    await x.briefing({ ...BRIEFING, conteudo: "Legenda pronta" });
    await x.concluir(1, 2, 3);
    return x;
  }

  it("designer não conclui o design sem enviar a versão", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await ateODesign(q);
      await eu(c.pessoas.designerA);
      await expect(t.isolado(() => x.concluir(4))).rejects.toThrow(
        /Envie a versão/,
      );
      const [v] = await x.versao();
      const [vinculo] = await q<{ tarefa_id: string }>(
        "select tarefa_id from versoes where id = $1",
        [v.id],
      );
      expect(vinculo.tarefa_id).toBe(await x.tarefa(4));
      await x.concluir(4);
    });
  });

  it("a versão só é enviada com a etapa de arquivo em andamento", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(t.isolado(() => x.versao())).rejects.toThrow(
        /etapa de arquivo/,
      );
      await x.briefing({ ...BRIEFING, conteudo: "Legenda pronta" });
      await x.concluir(1, 2, 3);
      await x.versao();
    });
  });

  it("devolver a peça invalida a versão: o design precisa entregar outra", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await ateODesign(q);
      await x.versao("v1.png");
      await x.concluir(4);
      await q("select devolver_tarefa($1, 'Trocar a imagem de fundo')", [
        await x.tarefa(5),
      ]);
      expect(
        (
          await q<{ estado: string }>(
            "select estado from versoes order by numero",
          )
        ).map((r) => r.estado),
      ).toEqual(["substituida"]);
      await expect(t.isolado(() => x.concluir(4))).rejects.toThrow(
        /Envie a versão/,
      );
      await x.versao("v2.png");
      await x.concluir(4, 5);
      expect(
        (
          await q<{ estado: string }>(
            "select estado from versoes order by numero",
          )
        ).map((r) => r.estado),
      ).toEqual(["substituida", "enviada"]);
    });
  });

  it("na animação, a versão do design não vale: cada etapa de arquivo entrega a sua", async () => {
    await t.isolado(async () => {
      const motion = (
        await db.query<{ id: string }>(
          "select id from formatos where agencia_id = $1 and nome = 'Motion'",
          [c.agA],
        )
      ).rows[0].id;
      await db.query(
        "insert into contrato_itens (agencia_id, contrato_id, formato_id, quantidade, regra_excedente) values ($1, $2, $3, 5, 'pedir_autorizacao')",
        [c.agA, contrato, motion],
      );
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const [p] = await q<{ id: string }>(
          "insert into pedidos (agencia_id, cliente_id, titulo) values ($1, $2, 'Motion') returning id",
          [c.agA, c.clientes.agroSul],
        );
        await q("select triar_pedido($1, $2, $3::jsonb)", [
          p.id,
          contrato,
          JSON.stringify([
            {
              formato_id: motion,
              quantidade: 1,
              data_publicacao: "2026-12-28",
            },
          ]),
        ]);
        const [peca] = await q<{ id: string }>(
          "select id from pecas where pedido_id = $1",
          [p.id],
        );
        const tar = async (o: number) =>
          (
            await q<{ id: string }>(
              "select id from tarefas where peca_id = $1 and ordem = $2",
              [peca.id, o],
            )
          )[0].id;
        const ver = () =>
          q(
            "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'a.mp4', $3)",
            [
              c.agA,
              peca.id,
              `${c.agA}/pecas/${c.clientes.agroSul}/${peca.id}/${randomUUID()}.mp4`,
            ],
          );
        await q("select salvar_briefing($1, $2::jsonb)", [
          peca.id,
          JSON.stringify({ ...BRIEFING, conteudo: "Roteiro do vídeo" }),
        ]);
        for (const o of [1, 2, 3])
          await q("select concluir_tarefa($1)", [await tar(o)]);
        await ver(); // Design
        await q("select concluir_tarefa($1)", [await tar(4)]);
        await expect(
          t.isolado(async () =>
            q("select concluir_tarefa($1)", [await tar(5)]),
          ),
        ).rejects.toThrow(/Envie a versão/);
        await ver(); // Animação
        await q("select concluir_tarefa($1)", [await tar(5)]);
      });
    });
  });

  it("formato sem etapa de arquivo aceita a versão a qualquer momento", async () => {
    await t.isolado(async () => {
      await db.query(
        "update formato_tarefas set entrega = 'nenhuma' where entrega = 'arquivo'",
      );
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        const [v] = await x.versao();
        const [r] = await q<{ tarefa_id: string | null }>(
          "select tarefa_id from versoes where id = $1",
          [v.id],
        );
        expect(r.tarefa_id).toBeNull();
      });
    });
  });
});
