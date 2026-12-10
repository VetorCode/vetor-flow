/**
 * Regras de acesso das Configurações (serviços, formatos, tarefas do formato)
 * e do convite por link.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, como, contar, isolado } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const umFormato = async (agencia: string, nome = "Post de feed") =>
  (
    await db.query<{ id: string }>(
      "select id from formatos where agencia_id = $1 and nome = $2",
      [agencia, nome],
    )
  ).rows[0].id;

describe("padrões de uma agência nova", () => {
  it("nasce com unidade, serviços, formatos e tarefas", async () => {
    const { rows } = await db.query<{
      servicos: string;
      formatos: string;
      tarefas: string;
      unidades: string;
    }>(
      `select (select count(*) from servicos where agencia_id = $1) servicos,
              (select count(*) from formatos where agencia_id = $1) formatos,
              (select count(*) from formato_tarefas where agencia_id = $1) tarefas,
              (select count(*) from unidades where agencia_id = $1) unidades`,
      [c.agA],
    );
    expect(Number(rows[0].servicos)).toBe(3);
    expect(Number(rows[0].formatos)).toBe(7);
    expect(Number(rows[0].tarefas)).toBeGreaterThan(30);
    expect(Number(rows[0].unidades)).toBe(1);
  });

  it("tarefas do Post de feed em ordem, com a aprovação do cliente sem cargo", async () => {
    const { rows } = await db.query<{
      titulo: string;
      tipo: string;
      cargo: string | null;
    }>(
      `select ft.titulo, ft.tipo, cg.chave cargo from formato_tarefas ft
       left join cargos cg on cg.id = ft.cargo_id
       where ft.formato_id = $1 order by ft.ordem`,
      [await umFormato(c.agA)],
    );
    expect(rows.map((r) => r.titulo)).toEqual([
      "Briefing",
      "Conteúdo",
      "Aprovação interna",
      "Design",
      "Aprovação interna",
      "Aprovação do cliente",
      "Agendamento",
    ]);
    expect(rows[5]).toMatchObject({ tipo: "aprovacao_cliente", cargo: null });
    expect(rows.map((r) => r.cargo)).toEqual([
      "atendimento",
      "redator",
      "atendimento",
      "designer",
      "atendimento",
      null,
      "social_media",
    ]);
    expect(rows[2].tipo).toBe("aprovacao_interna");
    expect(rows[4].tipo).toBe("aprovacao_interna");
  });

  it("os cargos das tarefas padrão são da própria agência", async () => {
    const { rows } = await db.query(
      `select 1 from formato_tarefas ft join cargos cg on cg.id = ft.cargo_id where cg.agencia_id <> ft.agencia_id`,
    );
    expect(rows).toHaveLength(0);
  });

  it("os 3 serviços já nascem com medida, ícone e cor, na ordem da agência", async () => {
    const { rows } = await db.query<{
      nome: string;
      medida: string;
      icone: string;
      cor: string;
    }>(
      `select nome, medida, icone, cor from servicos
       where agencia_id = $1 order by ordem`,
      [c.agA],
    );
    expect(rows.map((r) => r.nome)).toEqual([
      "Design",
      "Marketing digital",
      "Audiovisual",
    ]);
    expect(rows.every((r) => /^#[0-9a-f]{6}$/.test(r.cor) && r.icone)).toBe(
      true,
    );
    expect(rows.map((r) => r.medida)).toEqual(["peca", "peca", "diaria"]);
  });

  it("os formatos usados nos pedidos existem em cada serviço", async () => {
    const { rows } = await db.query<{ servico: string; formatos: string }>(
      `select s.nome servico, string_agg(f.nome, ', ' order by f.ordem) formatos
       from servicos s join formatos f on f.servico_id = s.id
       where s.agencia_id = $1 group by s.nome, s.ordem order by s.ordem`,
      [c.agA],
    );
    expect(rows.find((r) => r.servico === "Marketing digital")?.formatos).toBe(
      "Post de feed, Carrossel, Stories, Reels",
    );
    expect(rows.find((r) => r.servico === "Design")?.formatos).toBe(
      "Peça de design",
    );
    expect(rows.find((r) => r.servico === "Audiovisual")?.formatos).toBe(
      "Motion, Produção audiovisual",
    );
  });
});

describe("ícone e cor do serviço", () => {
  const mudar = (p: typeof c.pessoas.gestorA) =>
    como(p, c.agA, (q) =>
      q(
        "update servicos set icone = 'globe', cor = '#112233' where nome = 'Audiovisual' returning id",
      ),
    );

  it("gestor (configuracoes.editar) muda; designer não", async () => {
    await expect(mudar(c.pessoas.gestorA)).resolves.toHaveLength(1);
    await expect(mudar(c.pessoas.designerA)).resolves.toHaveLength(0);
  });

  it("recusa ícone com formato inválido e cor que não é hexadecimal", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "update servicos set icone = 'Ícone Ruim!' where nome = 'Audiovisual'",
        ),
      ),
    ).rejects.toThrow(/check/);
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q("update servicos set cor = 'vermelho' where nome = 'Audiovisual'"),
      ),
    ).rejects.toThrow(/check/);
  });

  it("gestor de uma agência não muda o serviço da outra", async () => {
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "update servicos set cor = '#000000' where agencia_id = $1 returning id",
          [c.agB],
        ),
      ),
    ).resolves.toHaveLength(0);
  });
});

describe("quem vê e quem muda a configuração", () => {
  it("equipe vê os formatos da própria agência e nada da outra", async () => {
    expect(
      await contar(c.pessoas.designerA, c.agA, "select 1 from formatos"),
    ).toBe(7);
    expect(
      await contar(
        c.pessoas.designerA,
        c.agA,
        "select 1 from formatos where agencia_id = $1",
        [c.agB],
      ),
    ).toBe(0);
    expect(
      await contar(c.pessoas.donoA, c.agB, "select 1 from formato_tarefas"),
    ).toBe(0);
  });

  it("cliente não vê serviços, formatos nem tarefas internas", async () => {
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from servicos"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from formatos"),
    ).toBe(0);
    expect(
      await contar(c.pessoas.clienteA, c.agA, "select 1 from formato_tarefas"),
    ).toBe(0);
  });

  it("gestor (configuracoes.editar) cria formato e tarefa; designer não", async () => {
    const criar = (p: typeof c.pessoas.gestorA) =>
      como(p, c.agA, async (q) => {
        const [s] = await q<{ id: string }>(
          "select id from servicos where nome = 'Design'",
        );
        const [f] = await q<{ id: string }>(
          "insert into formatos (agencia_id, servico_id, nome) values ($1, $2, 'Banner de site') returning id",
          [c.agA, s.id],
        );
        return q(
          "insert into formato_tarefas (agencia_id, formato_id, titulo, cargo_id, dias) values ($1, $2, 'Arte', $3, 2) returning id",
          [c.agA, f.id, c.cargosA.designer],
        );
      });
    await expect(criar(c.pessoas.gestorA)).resolves.toHaveLength(1);
    await expect(criar(c.pessoas.designerA)).rejects.toThrow(
      /row-level security/,
    );
  });

  it("não usa serviço ou cargo de outra agência (FK composta)", async () => {
    const servicoB = (
      await db.query<{ id: string }>(
        "select id from servicos where agencia_id = $1 limit 1",
        [c.agB],
      )
    ).rows[0].id;
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into formatos (agencia_id, servico_id, nome) values ($1, $2, 'Intruso')",
          [c.agA, servicoB],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
    const formatoA = await umFormato(c.agA);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into formato_tarefas (agencia_id, formato_id, titulo, cargo_id) values ($1, $2, 'Intrusa', $3)",
          [c.agA, formatoA, c.cargosB.designer],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("tarefa exige cargo de equipe; aprovação do cliente não leva cargo", async () => {
    const f = await umFormato(c.agA);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into formato_tarefas (agencia_id, formato_id, titulo, cargo_id) values ($1, $2, 'Aprovar', $3)",
          [c.agA, f, c.cargosA.cliente],
        ),
      ),
    ).rejects.toThrow(/cargo da equipe/);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into formato_tarefas (agencia_id, formato_id, titulo, tipo, cargo_id) values ($1, $2, 'Aprovar', 'aprovacao_cliente', $3)",
          [c.agA, f, c.cargosA.designer],
        ),
      ),
    ).rejects.toThrow(/formato_tarefa_cargo/);
    await expect(
      como(c.pessoas.donoA, c.agA, (q) =>
        q(
          "insert into formato_tarefas (agencia_id, formato_id, titulo, cargo_id) values ($1, $2, 'Sem cargo', null)",
          [c.agA, f],
        ),
      ),
    ).rejects.toThrow(/formato_tarefa_cargo/);
  });

  it("remover tarefa é lógico e fica no registro de atividade", async () => {
    const r = await como(c.pessoas.donoA, c.agA, async (q) => {
      const [tarefa] = await q<{ id: string }>(
        "select id from formato_tarefas where agencia_id = $1 limit 1",
        [c.agA],
      );
      await q("update formato_tarefas set excluido_em = now() where id = $1", [
        tarefa.id,
      ]);
      return q<{ acao: string }>(
        "select acao from atividades where registro_id = $1 order by criado_em desc limit 1",
        [tarefa.id],
      );
    });
    expect(r[0].acao).toBe("excluir"); // criado_em usa clock_timestamp(): a ordem vale dentro da transação
    await expect(
      como(c.pessoas.donoA, c.agA, (q) => q("delete from formato_tarefas")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("convite por link (ver_convite)", () => {
  async function convite(email: string) {
    return (
      await db.query<{ id: string }>(
        "insert into convites (agencia_id, email, cargo_id) values ($1, $2, $3) returning id",
        [c.agA, email, c.cargosA.designer],
      )
    ).rows[0].id;
  }

  it("dono do e-mail vê agência e cargo", async () => {
    await isolado(async () => {
      const id = await convite(c.pessoas.semVinculo.email);
      const [{ r }] = await como(c.pessoas.semVinculo, null, (q) =>
        q<{ r: Record<string, string> }>("select ver_convite($1) r", [id]),
      );
      expect(r).toMatchObject({
        status: "valido",
        agencia: "Vetor Digital",
        cargo: "Designer",
      });
    });
  });

  it("outra pessoa vê só o e-mail mascarado, sem agência", async () => {
    await isolado(async () => {
      const id = await convite(c.pessoas.semVinculo.email);
      const [{ r }] = await como(c.pessoas.donoB, c.agB, (q) =>
        q<{ r: Record<string, string> }>("select ver_convite($1) r", [id]),
      );
      expect(r.status).toBe("outro_email");
      expect(r).not.toHaveProperty("agencia");
      expect(r.email).toMatch(/\*\*\*@/);
    });
  });

  it("expirado e inexistente", async () => {
    await isolado(async () => {
      const id = await convite(c.pessoas.semVinculo.email);
      await db.query(
        "update convites set expira_em = now() - interval '1 day' where id = $1",
        [id],
      );
      const [{ r }] = await como(c.pessoas.semVinculo, null, (q) =>
        q<{ r: Record<string, string> }>("select ver_convite($1) r", [id]),
      );
      expect(r.status).toBe("expirado");
      const [{ r: r2 }] = await como(c.pessoas.semVinculo, null, (q) =>
        q<{ r: Record<string, string> }>(
          "select ver_convite(gen_random_uuid()) r",
        ),
      );
      expect(r2.status).toBe("nao_encontrado");
    });
  });

  it("visitante sem login não consulta convite", async () => {
    await expect(
      como(null, null, (q) => q("select ver_convite(gen_random_uuid())")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("o que as telas gravam (com retorno, como o app pede)", () => {
  it("dono: convite, cargo novo, troca de cargo, unidade, serviço, formato e tarefas", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      const [cv] = await q<{ id: string }>(
        "insert into convites (agencia_id, email, cargo_id, cliente_id, acesso) values ($1, 'nova@vetor.com', $2, null, '{}') returning id",
        [c.agA, c.cargosA.redator],
      );
      expect(cv.id).toBeTruthy();
      expect(
        await q(
          "select id, email, cargo_id, expira_em from convites where aceito_em is null and excluido_em is null",
        ),
      ).toHaveLength(1);
      expect(
        await q(
          "update convites set excluido_em = now() where id = $1 returning id",
          [cv.id],
        ),
      ).toHaveLength(1);

      const [cargo] = await q<{ id: string }>(
        "insert into cargos (agencia_id, nome, tipo, permissoes) values ($1, 'Coordenação', 'equipe', '{pedidos.triar}') returning id",
        [c.agA],
      );
      expect(
        await q(
          "update cargos set nome = 'Coordenação de conteúdo', permissoes = '{pedidos.triar,relatorios.ver}' where id = $1 returning id",
          [cargo.id],
        ),
      ).toHaveLength(1);

      const [m] = await q<{ id: string }>(
        "select id from membros where pessoa_id = $1",
        [c.pessoas.designerA.id],
      );
      expect(
        await q("update membros set cargo_id = $1 where id = $2 returning id", [
          cargo.id,
          m.id,
        ]),
      ).toHaveLength(1);
      expect(
        await q("update membros set ativo = false where id = $1 returning id", [
          m.id,
        ]),
      ).toHaveLength(1);

      const [u] = await q<{ id: string }>(
        "insert into unidades (agencia_id, nome, cor) values ($1, 'Produtora', '#2563EB') returning id",
        [c.agA],
      );
      const [s] = await q<{ id: string }>(
        "insert into servicos (agencia_id, nome, medida, unidade_id) values ($1, 'Produtora audiovisual', 'diaria', $2) returning id",
        [c.agA, u.id],
      );
      expect(
        await q(
          "insert into servicos (agencia_id, nome, medida, unidade_id) values ($1, 'Web', 'hora', null) returning id",
          [c.agA],
        ),
      ).toHaveLength(1);
      const [f] = await q<{ id: string }>(
        "insert into formatos (agencia_id, servico_id, nome, descricao) values ($1, $2, 'Institucional', null) returning id",
        [c.agA, s.id],
      );
      expect(
        await q(
          "update formatos set nome = 'Filme institucional', ativo = false where id = $1 returning id",
          [f.id],
        ),
      ).toHaveLength(1);

      const [t1] = await q<{ id: string }>(
        "insert into formato_tarefas (agencia_id, formato_id, ordem, titulo, tipo, cargo_id, dias, pos_publicacao) values ($1, $2, 1, 'Roteiro', 'trabalho', $3, 2, false) returning id",
        [c.agA, f.id, c.cargosA.redator],
      );
      await q(
        "insert into formato_tarefas (agencia_id, formato_id, ordem, titulo, tipo, cargo_id, dias) values ($1, $2, 2, 'Aprovação do roteiro', 'aprovacao_cliente', null, 2)",
        [c.agA, f.id],
      );
      expect(
        await q(
          "update formato_tarefas set ordem = 2 where id = $1 returning id",
          [t1.id],
        ),
      ).toHaveLength(1);
      expect(
        await q(
          "update formato_tarefas set excluido_em = now() where id = $1 returning id",
          [t1.id],
        ),
      ).toHaveLength(1);
      expect(
        await q("select formato_id from formato_tarefas where id = $1", [
          t1.id,
        ]),
      ).toHaveLength(1);
      expect(
        await q(
          "select id from servicos where unidade_id = $1 and excluido_em is null",
          [u.id],
        ),
      ).toHaveLength(1);
    });
  });

  it("gestor edita formatos mas não convida nem muda cargo de ninguém", async () => {
    await como(c.pessoas.gestorA, c.agA, async (q) => {
      const [f] = await q<{ id: string }>(
        "select id from formatos where nome = 'Stories'",
      );
      expect(
        await q(
          "update formatos set descricao = '1080x1920' where id = $1 returning id",
          [f.id],
        ),
      ).toHaveLength(1);
      const [m] = await q<{ id: string }>(
        "select id from membros where pessoa_id = $1",
        [c.pessoas.designerA.id],
      );
      expect(
        await q("update membros set ativo = false where id = $1 returning id", [
          m.id,
        ]),
      ).toHaveLength(0);
    });
    await expect(
      como(c.pessoas.gestorA, c.agA, (q) =>
        q(
          "insert into convites (agencia_id, email, cargo_id) values ($1, 'x@y.com', $2) returning id",
          [c.agA, c.cargosA.designer],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("meus_convites (quem entra sem agência)", () => {
  it("lista só os convites válidos do próprio e-mail", async () => {
    await isolado(async () => {
      const { semVinculo, donoB } = c.pessoas;
      await db.query(
        "insert into convites (agencia_id, email, cargo_id) values ($1, $2, $3)",
        [c.agA, semVinculo.email, c.cargosA.gestor],
      );
      await db.query(
        "insert into convites (agencia_id, email, cargo_id, expira_em) values ($1, $2, $3, now() - interval '1 day')",
        [c.agB, semVinculo.email, c.cargosB.designer],
      );
      const meus = await como(semVinculo, null, (q) =>
        q<{ agencia: string; cargo: string }>(
          "select agencia, cargo from meus_convites()",
        ),
      );
      expect(meus).toEqual([{ agencia: "Vetor Digital", cargo: "Gestor" }]);
      expect(await contar(donoB, c.agB, "select 1 from meus_convites()")).toBe(
        0,
      );
    });
  });

  it("não lista convite de agência onde a pessoa já está", async () => {
    await isolado(async () => {
      await db.query(
        "insert into convites (agencia_id, email, cargo_id) values ($1, $2, $3)",
        [c.agA, c.pessoas.designerA.email, c.cargosA.redator],
      );
      expect(
        await contar(
          c.pessoas.designerA,
          c.agA,
          "select 1 from meus_convites()",
        ),
      ).toBe(0);
    });
  });

  it("visitante sem login não chama", async () => {
    await expect(
      como(null, null, (q) => q("select * from meus_convites()")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("preciso_definir_senha", () => {
  it("diz se a conta logada ainda não tem senha", async () => {
    await isolado(async () => {
      await db.query(
        "update auth.users set encrypted_password = 'hash-qualquer' where id = $1",
        [c.pessoas.donoA.id],
      );
      expect(
        (
          await como(c.pessoas.donoA, c.agA, (q) =>
            q<{ r: boolean }>("select preciso_definir_senha() r"),
          )
        )[0].r,
      ).toBe(false);
      expect(
        (
          await como(c.pessoas.designerA, c.agA, (q) =>
            q<{ r: boolean }>("select preciso_definir_senha() r"),
          )
        )[0].r,
      ).toBe(true);
    });
  });

  it("visitante sem login não chama", async () => {
    await expect(
      como(null, null, (q) => q("select preciso_definir_senha()")),
    ).rejects.toThrow(/permission denied/);
  });
});
