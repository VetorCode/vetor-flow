/**
 * Propostas ricas: grupo e seções por serviço, agrupamento, blocos com imagens.
 * As imagens só valem se estiverem na pasta de propostas da própria agência.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
const { db, persistente } = t;
let c: Cenario;

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(db);
});
afterAll(() => t.encerrar());

const recusa = (fn: () => Promise<unknown>) => expect(fn()).rejects.toThrow();

const salvar = (
  blocos: unknown,
  itens: unknown,
  agrupar = "grupo",
  id: string | null = null,
) =>
  persistente<{ salvar_proposta: string }>(
    c.pessoas.donoA,
    c.agA,
    "select salvar_proposta($1, null, 'Cooperativa Boa', null, null, null, 'Marketing 2099', null, null, null, '{}'::jsonb, $2::jsonb, $3, $4::jsonb)",
    [
      id,
      JSON.stringify(itens),
      agrupar,
      blocos === undefined ? null : JSON.stringify(blocos),
    ],
  ).then((r) => r[0].salvar_proposta);

const item = (extra: Record<string, unknown> = {}) => ({
  titulo: "Marketing estratégico",
  periodicidade: "vigencia",
  valor_unitario: 60000,
  grupo: "Marketing",
  etapa: "Etapa 1",
  secoes: [
    { titulo: "Imersão e escuta", texto: "Entrevistas com a diretoria." },
    { titulo: "", texto: "sem título some" },
  ],
  ...extra,
});

describe("proposta com blocos e seções", () => {
  it("guarda grupo, seções, agrupamento e blocos; seção sem título é descartada", async () => {
    const img = `${c.agA}/propostas/abc-print.png`;
    const id = await salvar(
      [
        {
          tipo: "diagnostico",
          titulo: "O que vimos no Google",
          corpo: "Nota 4,6.",
          imagens: [{ caminho: img, legenda: "Avaliações" }],
        },
        { tipo: "texto", titulo: "", corpo: "", imagens: [] },
      ],
      [item()],
    );
    const p = (
      await db.query(
        "select agrupar_por, blocos from propostas where id = $1",
        [id],
      )
    ).rows[0];
    expect(p.agrupar_por).toBe("grupo");
    expect(p.blocos).toHaveLength(1);
    expect(p.blocos[0]).toMatchObject({
      tipo: "diagnostico",
      titulo: "O que vimos no Google",
    });
    expect(p.blocos[0].imagens[0]).toEqual({
      caminho: img,
      legenda: "Avaliações",
    });
    const i = (
      await db.query(
        "select grupo, etapa, secoes from proposta_itens where proposta_id = $1",
        [id],
      )
    ).rows[0];
    expect(i.grupo).toBe("Marketing");
    expect(i.secoes).toEqual([
      { titulo: "Imersão e escuta", texto: "Entrevistas com a diretoria." },
    ]);
  });

  it("recusa imagem de outra pasta ou de outra agência, e mais de 6 imagens", async () => {
    const mau = (caminho: string) => [
      {
        tipo: "diagnostico",
        titulo: "x",
        corpo: "",
        imagens: [{ caminho, legenda: "" }],
      },
    ];
    await recusa(() => salvar(mau(`${c.agB}/propostas/a.png`), [item()]));
    await recusa(() => salvar(mau(`${c.agA}/clientes/a.png`), [item()]));
    await recusa(() =>
      salvar(mau(`${c.agA}/propostas/../clientes/a.png`), [item()]),
    );
    const sete = Array.from({ length: 7 }, (_, k) => ({
      caminho: `${c.agA}/propostas/${k}.png`,
      legenda: "",
    }));
    await recusa(() =>
      salvar(
        [{ tipo: "diagnostico", titulo: "x", corpo: "", imagens: sete }],
        [item()],
      ),
    );
  });

  it("recusa agrupamento e tipo de bloco inválidos", async () => {
    await recusa(() => salvar([], [item()], "outro"));
    await recusa(() =>
      salvar(
        [{ tipo: "video", titulo: "x", corpo: "", imagens: [] }],
        [item()],
      ),
    );
  });

  it("editar sem mandar blocos mantém os que já existem", async () => {
    const id = await salvar(
      [{ tipo: "texto", titulo: "Leitura", corpo: "Texto.", imagens: [] }],
      [item()],
    );
    await salvar(undefined, [item()], "etapa", id);
    const p = (
      await db.query(
        "select agrupar_por, blocos from propostas where id = $1",
        [id],
      )
    ).rows[0];
    expect(p.agrupar_por).toBe("etapa");
    expect(p.blocos).toHaveLength(1);
  });

  it("o link público devolve blocos, agrupamento, grupo e seções; cópia leva tudo", async () => {
    const id = await salvar(
      [{ tipo: "texto", titulo: "Leitura", corpo: "Texto.", imagens: [] }],
      [item()],
    );
    await db.query("update propostas set status = 'enviada' where id = $1", [
      id,
    ]);
    const slug = (
      await db.query("select slug from propostas where id = $1", [id])
    ).rows[0].slug;
    const pub = (await db.query("select proposta_publica($1) as p", [slug]))
      .rows[0].p;
    expect(pub.agrupar_por).toBe("grupo");
    expect(pub.blocos[0].titulo).toBe("Leitura");
    expect(pub.itens[0].grupo).toBe("Marketing");
    expect(pub.itens[0].secoes).toHaveLength(1);
    const copia = (
      await persistente<{ duplicar_proposta: string }>(
        c.pessoas.donoA,
        c.agA,
        "select duplicar_proposta($1, 'Outra Coop')",
        [id],
      )
    )[0].duplicar_proposta;
    const cp = (
      await db.query(
        "select agrupar_por, blocos from propostas where id = $1",
        [copia],
      )
    ).rows[0];
    expect(cp.agrupar_por).toBe("grupo");
    expect(cp.blocos).toHaveLength(1);
    const ci = (
      await db.query(
        "select grupo, secoes from proposta_itens where proposta_id = $1",
        [copia],
      )
    ).rows[0];
    expect(ci.grupo).toBe("Marketing");
    expect(ci.secoes).toHaveLength(1);
  });
});
