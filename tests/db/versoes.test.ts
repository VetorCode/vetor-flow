/**
 * Versões e aprovação: a equipe do cliente envia versões; a aprovação do cliente só começa
 * com uma versão enviada; o cliente (ou a gestão por ele) aprova ou pede ajuste.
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
let contrato: string;
let fPost: string;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
  // fluxo com etapa de Atendimento e sem entregas: estes testes cuidam só do andamento
  await fluxoComEtapaAtendimento(db, c.agA);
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

const caminho = (peca: string, cliente = c.clientes.agroSul) =>
  `${c.agA}/pecas/${cliente}/${peca}/${randomUUID()}.png`;
const enviar = (q: Consulta, peca: string, nome = "arte.png") =>
  q<{ id: string }>(
    "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, $3, $4) returning id",
    [c.agA, peca, nome, caminho(peca)],
  );

/** Cria um pedido de 1 post (como a gestão) e devolve a peça e um atalho para as tarefas. */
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
  const dados = async () =>
    (
      await q<{ status: string; rodadas_ajuste_usadas: number }>(
        "select status, rodadas_ajuste_usadas from pecas where id = $1",
        [peca.id],
      )
    )[0];
  const concluir = async (...ordens: number[]) => {
    for (const o of ordens)
      await q("select concluir_tarefa($1)", [await tarefa(o)]);
  };
  const estados = async () =>
    (
      await q<{ estado: string }>(
        "select estado from versoes where peca_id = $1 order by numero",
        [peca.id],
      )
    ).map((r) => r.estado);
  return { peca: peca.id, tarefa, dados, concluir, estados };
}

describe("enviar versões", () => {
  it("a equipe do cliente envia; o número é sequencial e a versão nova substitui a interna anterior", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await eu(c.pessoas.designerA);
      await enviar(q, x.peca);
      await enviar(q, x.peca, "arte-v2.png");
      const v = await q<{ numero: number; estado: string; cliente_id: string }>(
        "select numero, estado, cliente_id from versoes where peca_id = $1 order by numero",
        [x.peca],
      );
      expect(v).toEqual([
        { numero: 1, estado: "substituida", cliente_id: c.clientes.agroSul },
        { numero: 2, estado: "interna", cliente_id: c.clientes.agroSul },
      ]);
    });
  });

  it("quem não está na equipe do cliente não vê nem envia", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await enviar(q, x.peca);
      await eu(c.pessoas.freela);
      expect(await q("select 1 from versoes")).toHaveLength(0);
      await expect(t.isolado(() => enviar(q, x.peca))).rejects.toThrow(
        /row-level security/,
      );
    });
  });

  it("o arquivo precisa estar na pasta da peça, e o estado não vem do cliente da chamada", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await expect(
        t.isolado(() =>
          q(
            "insert into versoes (agencia_id, peca_id, nome, caminho) values ($1, $2, 'x.png', $3)",
            [
              c.agA,
              x.peca,
              `${c.agA}/pecas/${c.clientes.aurora}/${x.peca}/x.png`,
            ],
          ),
        ),
      ).rejects.toThrow(/versao_na_pasta_da_peca/);
      await expect(
        t.isolado(() =>
          q(
            "insert into versoes (agencia_id, peca_id, nome, caminho, estado) values ($1, $2, 'x.png', $3, 'aprovada')",
            [c.agA, x.peca, caminho(x.peca)],
          ),
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("peça cancelada não recebe versão; versão interna pode ser descartada (exclusão lógica)", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      const [v] = await enviar(q, x.peca);
      await q("update versoes set excluido_em = now() where id = $1", [v.id]);
      expect(
        await q(
          "select 1 from versoes where id = $1 and excluido_em is not null",
          [v.id],
        ),
      ).toHaveLength(1);
      await q("select cancelar_peca($1)", [x.peca]);
      await expect(t.isolado(() => enviar(q, x.peca))).rejects.toThrow(
        /não recebe novas versões/,
      );
    });
  });
});

describe("da aprovação interna para o cliente", () => {
  it("sem versão não passa; com versão, a última vai para o cliente e as outras ficam substituídas", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.concluir(1, 2, 3, 4, 5);
      await expect(t.isolado(() => x.concluir(6))).rejects.toThrow(
        /Envie uma versão/,
      );
      await enviar(q, x.peca);
      await enviar(q, x.peca, "final.png");
      await x.concluir(6);
      expect(await x.estados()).toEqual(["substituida", "enviada"]);
      expect((await x.dados()).status).toBe("aprovacao_cliente");
      // com versão aguardando, concluir a etapa direto não é o caminho
      await expect(t.isolado(() => x.concluir(7))).rejects.toThrow(
        /aguardando o cliente/,
      );
    });
  });

  it("peça antiga, sem nenhuma versão enviada, ainda pode ser concluída pela gestão (e só por ela)", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.concluir(1, 2, 3, 4, 5);
      await enviar(q, x.peca);
      await x.concluir(6);
      // como superusuário: a versão some, como numa peça anterior às versões
      await db.query("reset role");
      await db.query("delete from versoes where peca_id = $1", [x.peca]);
      await db.query("set local role authenticated");
      await eu(c.pessoas.atendA);
      await expect(t.isolado(() => x.concluir(7))).rejects.toThrow(
        /pelo cliente/,
      );
      await eu(c.pessoas.gestorA);
      await x.concluir(7);
      expect((await x.dados()).status).toBe("aprovada");
    });
  });
});

describe("decisão do cliente", () => {
  /** Leva uma peça até a aprovação do cliente, com a versão enviada. */
  async function aguardandoCliente(q: Consulta) {
    const x = await umPost(q);
    await x.concluir(1, 2, 3, 4, 5);
    await enviar(q, x.peca);
    await x.concluir(6);
    const [v] = await q<{ id: string; caminho: string }>(
      "select id, caminho from versoes where peca_id = $1 and estado = 'enviada'",
      [x.peca],
    );
    return { ...x, versao: v.id, caminhoVersao: v.caminho };
  }
  const liberar = (
    pessoa: Pessoa,
    cliente = c.clientes.agroSul,
    aprovar = true,
  ) =>
    db.query(
      "update acessos_cliente set pode_aprovar = $3 where pessoa_id = $1 and cliente_id = $2",
      [pessoa.id, cliente, aprovar],
    );

  it("contato com permissão aprova: versão aprovada, etapa concluída e peça aprovada", async () => {
    await t.isolado(async () => {
      await liberar(c.pessoas.clienteA);
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await aguardandoCliente(q);
        await eu(c.pessoas.clienteA);
        await q("select decidir_versao($1, 'aprovar', 'Ficou ótimo')", [
          x.versao,
        ]);
        await eu(c.pessoas.gestorA);
        expect(await x.estados()).toEqual(["aprovada"]);
        expect((await x.dados()).status).toBe("aprovada");
        const [v] = await q<{
          decidida_pela_equipe: boolean;
          comentario_decisao: string;
          decidida_por: string;
        }>(
          "select decidida_pela_equipe, comentario_decisao, decidida_por from versoes where id = $1",
          [x.versao],
        );
        expect(v).toEqual({
          decidida_pela_equipe: false,
          comentario_decisao: "Ficou ótimo",
          decidida_por: c.pessoas.clienteA.id,
        });
        const [t7] = await q<{ status: string }>(
          "select status from tarefas where id = $1",
          [await x.tarefa(7)],
        );
        expect(t7.status).toBe("concluida");
        // a próxima etapa (Agendamento) começou
        const [t8] = await q<{ status: string }>(
          "select status from tarefas where id = $1",
          [await x.tarefa(8)],
        );
        expect(t8.status).toBe("em_andamento");
      });
    });
  });

  it("pedir ajuste soma uma rodada e devolve a peça ao design; a versão nova volta ao cliente", async () => {
    await t.isolado(async () => {
      await liberar(c.pessoas.clienteA);
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await aguardandoCliente(q);
        await eu(c.pessoas.clienteA);
        await expect(
          t.isolado(() =>
            q("select decidir_versao($1, 'ajuste', null)", [x.versao]),
          ),
        ).rejects.toThrow(/Explique o que precisa/);
        await q(
          "select decidir_versao($1, 'ajuste', 'Trocar a cor do título')",
          [x.versao],
        );
        await eu(c.pessoas.gestorA);
        expect(await x.estados()).toEqual(["ajuste"]);
        expect(await x.dados()).toEqual({
          status: "em_ajuste",
          rodadas_ajuste_usadas: 1,
        });
        const tarefas = await q<{
          ordem: number;
          status: string;
          motivo_devolucao: string | null;
        }>(
          "select ordem, status, motivo_devolucao from tarefas where peca_id = $1 and ordem between 5 and 7 order by ordem",
          [x.peca],
        );
        expect(tarefas.map((r) => r.status)).toEqual([
          "em_andamento",
          "pendente",
          "pendente",
        ]);
        expect(tarefas[0].motivo_devolucao).toBe(
          "Ajuste pedido pelo cliente: Trocar a cor do título",
        );

        // refaz: sem versão nova não passa; com ela, volta ao cliente
        await x.concluir(5);
        await expect(t.isolado(() => x.concluir(6))).rejects.toThrow(
          /Envie uma versão/,
        );
        await enviar(q, x.peca, "v2.png");
        await x.concluir(6);
        expect(await x.estados()).toEqual(["ajuste", "enviada"]);
        expect((await x.dados()).status).toBe("aprovacao_cliente");
        await aprovarComo(q, c.pessoas.clienteA, x.peca);
        expect(await x.estados()).toEqual(["ajuste", "aprovada"]);
        expect((await x.dados()).status).toBe("aprovada");
      });
    });
  });

  it("legenda da peça: a equipe escreve, o cliente não, e o limite vale", async () => {
    await t.isolado(async () => {
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        await q("select definir_legenda_peca($1, $2)", [
          x.peca,
          "  Novo carregador chegando  ",
        ]);
        const [r] = await q<{ legenda: string }>(
          "select legenda from pecas where id = $1",
          [x.peca],
        );
        expect(r.legenda).toBe("Novo carregador chegando");
        await expect(
          t.isolado(() =>
            q("select definir_legenda_peca($1, $2)", [
              x.peca,
              "a".repeat(2201),
            ]),
          ),
        ).rejects.toThrow(/2\.200/);
        await eu(c.pessoas.clienteA);
        try {
          await expect(
            t.isolado(() =>
              q("select definir_legenda_peca($1, 'x')", [x.peca]),
            ),
          ).rejects.toThrow(/equipe/);
        } finally {
          await eu(c.pessoas.gestorA);
        }
      });
    });
  });

  it("reabrir peça aprovada: gestão e atendimento escolhem a etapa de volta; a versão aprovada é substituída", async () => {
    await t.isolado(async () => {
      await liberar(c.pessoas.clienteA);
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await aguardandoCliente(q);
        await aprovarComo(q, c.pessoas.clienteA, x.peca);
        expect((await x.dados()).status).toBe("aprovada");
        const etapas = await q<{ id: string; ordem: number; titulo: string }>(
          "select id, ordem, titulo from tarefas where peca_id = $1 and tipo = 'trabalho' and not pos_publicacao order by ordem",
          [x.peca],
        );
        const destino = etapas[1]; // volta para uma etapa de trabalho do meio
        const tentar = async (p: Pessoa, motivo = "Aprovado por engano") => {
          await eu(p);
          try {
            await t.isolado(() =>
              q("select reabrir_peca($1, $2, $3)", [
                x.peca,
                destino.id,
                motivo,
              ]),
            );
          } finally {
            await eu(c.pessoas.gestorA);
          }
        };
        await expect(tentar(c.pessoas.designerA)).rejects.toThrow(
          /gestão e o atendimento/,
        );
        await expect(tentar(c.pessoas.clienteA)).rejects.toThrow();
        await expect(tentar(c.pessoas.gestorA, "x")).rejects.toThrow(
          /Explique/,
        );
        // etapa de aprovação não serve de destino
        const [aprov] = await q<{ id: string }>(
          "select id from tarefas where peca_id = $1 and tipo = 'aprovacao_cliente'",
          [x.peca],
        );
        await expect(
          t.isolado(() =>
            q("select reabrir_peca($1, $2, 'motivo')", [x.peca, aprov.id]),
          ),
        ).rejects.toThrow(/etapa de trabalho/);

        await eu(c.pessoas.atendA);
        await q("select reabrir_peca($1, $2, 'Aprovado por engano')", [
          x.peca,
          destino.id,
        ]);
        await eu(c.pessoas.gestorA);

        expect(await x.estados()).toEqual(["substituida"]);
        const d = await x.dados();
        expect(d.status).toBe("em_producao");
        expect(d.rodadas_ajuste_usadas).toBe(0); // não conta como ajuste do cliente
        const ts = await q<{
          ordem: number;
          status: string;
          motivo_devolucao: string | null;
        }>(
          "select ordem, status, motivo_devolucao from tarefas where peca_id = $1 order by ordem",
          [x.peca],
        );
        for (const r of ts) {
          if (r.ordem < destino.ordem) expect(r.status).toBe("concluida");
          else if (r.ordem === destino.ordem) {
            expect(r.status).toBe("em_andamento");
            expect(r.motivo_devolucao).toBe(
              "Aprovação reaberta: Aprovado por engano",
            );
          } else expect(r.status).toBe("pendente");
        }
        // peça ainda não aprovada pelo cliente não reabre
        await expect(
          t.isolado(() =>
            q("select reabrir_peca($1, $2, 'motivo valido')", [
              x.peca,
              destino.id,
            ]),
          ),
        ).rejects.toThrow(/ainda não foi aprovada/);
      });
    });
  });

  async function aprovarComo(q: Consulta, pessoa: Pessoa, peca: string) {
    const [v] = await q<{ id: string }>(
      "select id from versoes where peca_id = $1 and estado = 'enviada'",
      [peca],
    );
    await eu(pessoa);
    await q("select decidir_versao($1, 'aprovar', null)", [v.id]);
    await eu(c.pessoas.gestorA);
  }

  it("contato sem 'pode aprovar', de outro cliente ou equipe sem gestão não decidem", async () => {
    await t.isolado(async () => {
      await liberar(c.pessoas.clienteA, c.clientes.agroSul, false);
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await aguardandoCliente(q);
        const tentar = async (p: Pessoa) => {
          await eu(p);
          await expect(
            t.isolado(() =>
              q("select decidir_versao($1, 'aprovar', null)", [x.versao]),
            ),
          ).rejects.toThrow(/permissão|Só o cliente/);
        };
        await tentar(c.pessoas.clienteA); // pode_aprovar desligado
        await tentar(c.pessoas.atendA);
        await tentar(c.pessoas.designerA);
        await tentar(c.pessoas.freela);
        await db.query("reset role");
        await liberar(c.pessoas.clienteA, c.clientes.agroSul, true);
        await db.query("set local role authenticated");
        await eu(c.pessoas.clienteA);
        await q("select decidir_versao($1, 'aprovar', null)", [x.versao]); // com a permissão, passa
      });
    });
  });

  it("a gestão decide por ele, e fica registrado que foi a equipe", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await aguardandoCliente(q);
      await q("select decidir_versao($1, 'aprovar', 'Aprovado por telefone')", [
        x.versao,
      ]);
      const [v] = await q<{ estado: string; decidida_pela_equipe: boolean }>(
        "select estado, decidida_pela_equipe from versoes where id = $1",
        [x.versao],
      );
      expect(v).toEqual({ estado: "aprovada", decidida_pela_equipe: true });
    });
  });

  it("só decide sobre versão enviada, uma vez, e com decisão válida", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await aguardandoCliente(q);
      await expect(
        t.isolado(() =>
          q("select decidir_versao($1, 'talvez', null)", [x.versao]),
        ),
      ).rejects.toThrow(/Decisão inválida/);
      await q("select decidir_versao($1, 'aprovar', null)", [x.versao]);
      await expect(
        t.isolado(() =>
          q("select decidir_versao($1, 'aprovar', null)", [x.versao]),
        ),
      ).rejects.toThrow(/não está aguardando/);

      const y = await umPost(q);
      await y.concluir(1, 2, 3, 4, 5);
      const [interna] = await enviar(q, y.peca);
      await expect(
        t.isolado(() =>
          q("select decidir_versao($1, 'aprovar', null)", [interna.id]),
        ),
      ).rejects.toThrow(/não está aguardando/);
    });
  });

  it("o cliente só vê o que já foi enviado a ele, e o arquivo segue a mesma regra", async () => {
    await t.isolado(async () => {
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        await x.concluir(1, 2, 3, 4, 5);
        const [interna] = await enviar(q, x.peca);
        const [{ caminho: arquivoInterno }] = await q<{ caminho: string }>(
          "select caminho from versoes where id = $1",
          [interna.id],
        );
        await db.query(
          "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
          [arquivoInterno],
        );

        // interna: o contato não vê a versão nem o arquivo; a equipe vê os dois
        expect(
          await contar(c.pessoas.clienteA, c.agA, "select 1 from versoes"),
        ).toBe(0);
        expect(
          await contar(
            c.pessoas.clienteA,
            c.agA,
            "select 1 from storage.objects where name = $1",
            [arquivoInterno],
          ),
        ).toBe(0);
        expect(
          await contar(
            c.pessoas.designerA,
            c.agA,
            "select 1 from storage.objects where name = $1",
            [arquivoInterno],
          ),
        ).toBe(1);
        expect(
          await contar(
            c.pessoas.freela,
            c.agA,
            "select 1 from storage.objects where name = $1",
            [arquivoInterno],
          ),
        ).toBe(0);

        await eu(c.pessoas.gestorA);
        await x.concluir(6);
        expect(
          await contar(c.pessoas.clienteA, c.agA, "select 1 from versoes"),
        ).toBe(1);
        expect(
          await contar(
            c.pessoas.clienteA,
            c.agA,
            "select 1 from storage.objects where name = $1",
            [arquivoInterno],
          ),
        ).toBe(1);
        // o contato não grava nada em versoes
        await como(c.pessoas.clienteA, c.agA, async (qc) => {
          expect(
            await qc("update versoes set excluido_em = now() returning id"),
          ).toHaveLength(0);
          await expect(t.isolado(() => enviar(qc, x.peca))).rejects.toThrow(
            /row-level security|permission denied/,
          );
        });
      });
    });
  });
});

describe("o que o portal mostra ao cliente", () => {
  it("o contato vê a peça que espera por ele, o pedido e o próprio acesso, mas nunca as tarefas", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      // em produção: o cliente ainda não vê a peça
      expect(
        await contar(
          c.pessoas.clienteA,
          c.agA,
          "select 1 from pecas where id = $1",
          [x.peca],
        ),
      ).toBe(0);
      await x.concluir(1, 2, 3, 4, 5);
      await enviar(q, x.peca);
      await x.concluir(6);

      await eu(c.pessoas.clienteA);
      expect(
        await q(
          "select 1 from pecas where id = $1 and status = 'aprovacao_cliente'",
          [x.peca],
        ),
      ).toHaveLength(1);
      expect(await q("select 1 from pedidos")).not.toHaveLength(0);
      expect(await q("select 1 from tarefas")).toHaveLength(0);
      expect(
        await q<{ pode_aprovar: boolean }>(
          "select pode_aprovar from acessos_cliente",
        ),
      ).toEqual([{ pode_aprovar: true }]);
      // outro cliente da mesma agência não aparece
      expect(
        await q("select 1 from pecas where cliente_id = $1", [
          c.clientes.aurora,
        ]),
      ).toHaveLength(0);
    });
  });
});

describe("rastro", () => {
  it("envio e decisão ficam no histórico", async () => {
    await t.isolado(async () => {
      await db.query(
        "update acessos_cliente set pode_aprovar = true where pessoa_id = $1",
        [c.pessoas.clienteA.id],
      );
      await como(c.pessoas.gestorA, c.agA, async (q) => {
        const x = await umPost(q);
        await x.concluir(1, 2, 3, 4, 5);
        await enviar(q, x.peca);
        await x.concluir(6);
        const [v] = await q<{ id: string }>(
          "select id from versoes where peca_id = $1",
          [x.peca],
        );
        await q("select decidir_versao($1, 'aprovar', null)", [v.id]);
        const acoes = await q<{ acao: string; estado: string | null }>(
          "select acao, depois ->> 'estado' as estado from atividades where tabela = 'versoes' and registro_id = $1 order by criado_em, id",
          [v.id],
        );
        expect(acoes.map((a) => `${a.acao}:${a.estado}`)).toEqual([
          "criar:interna",
          "alterar:enviada",
          "alterar:aprovada",
        ]);
      });
    });
  });
});

describe("versão com vários arquivos", () => {
  it("a equipe acrescenta arquivos à versão; o cliente só os vê depois do envio; comentário indica o arquivo", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const x = await umPost(q);
      await x.concluir(1, 2, 3, 4, 5);
      await eu(c.pessoas.designerA);
      const [v] = await enviar(q, x.peca, "slide-1.png");
      const extra = (n: number) =>
        `${c.agA}/pecas/${c.clientes.agroSul}/${x.peca}/${randomUUID()}-slide-${n}.png`;
      const subiu = async (cam: string) =>
        q(
          "insert into storage.objects (bucket_id, name) values ('arquivos', $1)",
          [cam],
        );
      const c2 = extra(2);
      // arquivo que não subiu ao Storage
      await expect(
        t.isolado(() =>
          q("select anexar_arquivo_versao($1, $2, 'slide-2.png', 100)", [
            v.id,
            c2,
          ]),
        ),
      ).rejects.toThrow();
      await subiu(c2);
      await q(
        "select anexar_arquivo_versao($1, $2, 'slide-2.png', 100, 'image/png')",
        [v.id, c2],
      );
      const c3 = extra(3);
      await subiu(c3);
      await q("select anexar_arquivo_versao($1, $2, 'slide-3.png', 100)", [
        v.id,
        c3,
      ]);
      // caminho de outra peça é recusado
      const fora = `${c.agA}/pecas/${c.clientes.agroSul}/${randomUUID()}/x.png`;
      await subiu(fora);
      await expect(
        t.isolado(() =>
          q("select anexar_arquivo_versao($1, $2, 'x.png', 100)", [v.id, fora]),
        ),
      ).rejects.toThrow();
      expect(
        (
          await q<{ ordem: number }>(
            "select ordem from versao_arquivos where versao_id = $1 order by ordem",
            [v.id],
          )
        ).map((r) => r.ordem),
      ).toEqual([2, 3]);

      // o cliente ainda não vê (versão interna)
      await eu(c.pessoas.clienteA);
      expect(await q("select 1 from versao_arquivos")).toHaveLength(0);
      // quem não é da equipe não acrescenta
      await expect(
        t.isolado(() =>
          q("select anexar_arquivo_versao($1, $2, 'y.png', 1)", [v.id, c2]),
        ),
      ).rejects.toThrow();

      // enviada ao cliente: ele vê os arquivos e comenta no slide 3
      await eu(c.pessoas.gestorA);
      await x.concluir(6);
      await eu(c.pessoas.clienteA);
      const arquivos = await q<{ id: string; nome: string }>(
        "select id, nome from versao_arquivos order by ordem",
      );
      expect(arquivos.map((a) => a.nome)).toEqual([
        "slide-2.png",
        "slide-3.png",
      ]);
      const [nota] = await q<{ arquivo_id: string }>(
        "insert into anotacoes (agencia_id, versao_id, arquivo_id, x, y, texto) values ($1, $2, $3, 10, 10, 'Trocar a cor') returning arquivo_id",
        [c.agA, v.id, arquivos[1].id],
      );
      expect(nota.arquivo_id).toBe(arquivos[1].id);
      // arquivo de outra versão não vale
      await expect(
        t.isolado(() =>
          q(
            "insert into anotacoes (agencia_id, versao_id, arquivo_id, x, y, texto) values ($1, $2, $3, 1, 1, 'x')",
            [c.agA, v.id, randomUUID()],
          ),
        ),
      ).rejects.toThrow();
      // outra agência não enxerga
      await q("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: c.pessoas.donoB.id,
          email: c.pessoas.donoB.email,
          role: "authenticated",
          agencia_id: c.agB,
        }),
      ]);
      expect(await q("select 1 from versao_arquivos")).toHaveLength(0);
    });
  });
});
