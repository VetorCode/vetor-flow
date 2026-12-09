/** Kit de marca: oito posições por agência e por cliente, quem envia, quem lê e as travas. */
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

/** Confere que o banco recusa, sem abortar a transação do teste (savepoint). */
async function recusa(
  q: (s: string, p?: unknown[]) => Promise<unknown[]>,
  fn: () => Promise<unknown>,
) {
  await q("savepoint tentativa");
  await expect(fn()).rejects.toThrow();
  await q("rollback to savepoint tentativa");
}

const pastaAgencia = () => `${c.agA}/agencia/${crypto.randomUUID()}.png`;
const pastaCliente = (cliente: string) =>
  `${c.agA}/clientes/${cliente}/${crypto.randomUUID()}.png`;

const novo = (
  q: (s: string, p?: unknown[]) => Promise<unknown[]>,
  cliente: string | null,
  slot: string,
  caminho: string | null,
  link: string | null = null,
) =>
  q(
    `insert into marca_arquivos (agencia_id, cliente_id, slot, nome, caminho, link)
     values ($1, $2, $3, 'arquivo', $4, $5) returning id`,
    [c.agA, cliente, slot, caminho, link],
  );

describe("kit de marca da agência", () => {
  it("quem edita configurações envia; quem não edita, não", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await expect(
        novo(q, null, "principal", pastaAgencia()),
      ).resolves.toBeTruthy();
    });
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await recusa(q, () => novo(q, null, "icone", pastaAgencia()));
    });
  });

  it("o contato do cliente não enxerga o kit da agência", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await novo(q, null, "horizontal", pastaAgencia());
      expect(
        (await q("select 1 from marca_arquivos where cliente_id is null"))
          .length,
      ).toBeGreaterThan(0);
    });
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      expect(
        await q("select 1 from marca_arquivos where cliente_id is null"),
      ).toHaveLength(0);
    });
  });

  it("outra agência não vê nada", async () => {
    await como(c.pessoas.donoB, c.agB, async (q) => {
      expect(await q("select 1 from marca_arquivos")).toHaveLength(0);
    });
  });
});

describe("kit de marca do cliente", () => {
  it("quem atende o cliente (clientes.editar) envia", async () => {
    await como(c.pessoas.atendA, c.agA, async (q) => {
      await expect(
        novo(
          q,
          c.clientes.agroSul,
          "principal",
          pastaCliente(c.clientes.agroSul),
        ),
      ).resolves.toBeTruthy();
    });
  });

  it("o designer, sem clientes.editar, não envia", async () => {
    await como(c.pessoas.designerA, c.agA, async (q) => {
      await recusa(q, () =>
        novo(
          q,
          c.clientes.agroSul,
          "negativo",
          pastaCliente(c.clientes.agroSul),
        ),
      );
    });
  });

  it("o contato do cliente lê o kit do próprio cliente, mas não envia", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await novo(
        q,
        c.clientes.agroSul,
        "positivo",
        pastaCliente(c.clientes.agroSul),
      );
    });
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      // dentro de uma só chamada: o dono insere como superusuário e o contato lê
      await q("reset role");
      await q(
        "insert into marca_arquivos (agencia_id, cliente_id, slot, nome, caminho) values ($1, $2, 'vertical', 'v', $3)",
        [c.agA, c.clientes.agroSul, pastaCliente(c.clientes.agroSul)],
      );
      await q("set local role authenticated");
      expect(
        (await q("select 1 from marca_arquivos where slot = 'vertical'"))
          .length,
      ).toBe(1);
      await recusa(q, () =>
        novo(q, c.clientes.agroSul, "icone", pastaCliente(c.clientes.agroSul)),
      );
    });
  });

  it("o contato não vê o kit de outro cliente", async () => {
    await como(c.pessoas.clienteA, c.agA, async (q) => {
      await q("reset role");
      await q(
        "insert into marca_arquivos (agencia_id, cliente_id, slot, nome, caminho) values ($1, $2, 'principal', 'o', $3)",
        [c.agA, c.clientes.aurora, pastaCliente(c.clientes.aurora)],
      );
      await q("set local role authenticated");
      expect(
        await q("select 1 from marca_arquivos where cliente_id = $1", [
          c.clientes.aurora,
        ]),
      ).toHaveLength(0);
    });
  });
});

describe("travas do kit", () => {
  it("só uma posição ativa por dono; trocar libera a posição", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      const antigo = (
        await novo(
          q,
          c.clientes.agroSul,
          "vetor",
          pastaCliente(c.clientes.agroSul),
        )
      )[0] as { id: string };
      await recusa(q, () =>
        novo(q, c.clientes.agroSul, "vetor", pastaCliente(c.clientes.agroSul)),
      );
      await q("update marca_arquivos set excluido_em = now() where id = $1", [
        antigo.id,
      ]);
      await expect(
        novo(q, c.clientes.agroSul, "vetor", pastaCliente(c.clientes.agroSul)),
      ).resolves.toBeTruthy();
    });
  });

  it("o arquivo precisa estar na pasta certa", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await recusa(q, () =>
        novo(q, c.clientes.aurora, "icone", pastaCliente(c.clientes.agroSul)),
      );
      await recusa(q, () => novo(q, null, "icone", `${c.agB}/agencia/x.png`));
    });
  });

  it("link só no manual, e só http(s)", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await expect(
        novo(
          q,
          c.clientes.aurora,
          "manual",
          null,
          "https://marca.exemplo.com/brandbook",
        ),
      ).resolves.toBeTruthy();
      await recusa(q, () =>
        novo(q, c.clientes.aurora, "icone", null, "https://x.com"),
      );
      await recusa(q, () =>
        novo(q, c.clientes.agroSul, "manual", null, "javascript:alert(1)"),
      );
      await recusa(q, () =>
        novo(
          q,
          c.clientes.agroSul,
          "manual",
          pastaCliente(c.clientes.agroSul),
          "https://x.com",
        ),
      );
    });
  });

  it("posição inventada é recusada", async () => {
    await como(c.pessoas.donoA, c.agA, async (q) => {
      await recusa(q, () => novo(q, null, "outra", pastaAgencia()));
    });
  });
});
