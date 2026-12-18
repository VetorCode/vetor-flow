import { afterAll, beforeAll, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
let c: Cenario;
const inserir =
  "insert into assinaturas_publicadas (agencia_id, cliente_id, nome, email, conteudo) values ($1, $2, 'Ana', 'ana@empresa.example', '{}')";
const fila = "select 1 from assinaturas_publicadas where excluido_em is null";
const enviar =
  "insert into storage.objects (bucket_id, name) values ('assinaturas', $1)";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(t.db);
});
afterAll(() => t.encerrar());

async function habilitar() {
  await t.persistente(
    c.pessoas.donoA,
    c.agA,
    "select salvar_visual_assinatura_email($1, 'https://empresa.example/', '', '', true, '#ffffff', 'nenhuma', 'editorial', '')",
    [c.clientes.agroSul],
  );
}

it("sem liberação o cliente não vê, não publica e não envia imagem", async () => {
  await t.isolado(async () => {
    await habilitar();
    const { clienteA } = c.pessoas;
    expect(await t.contar(clienteA, c.agA, fila)).toBe(0);
    await expect(
      t.como(clienteA, c.agA, (q) => q(inserir, [c.agA, c.clientes.agroSul])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      t.como(clienteA, c.agA, (q) =>
        q(enviar, [`${c.clientes.agroSul}/x/foto.png`]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      t.como(clienteA, c.agA, (q) =>
        q(
          "select salvar_visual_assinatura_cliente($1, '', 'x', '#ffffff', 'nenhuma', 'editorial', '')",
          [c.clientes.agroSul],
        ),
      ),
    ).rejects.toThrow(/não liberou/);
  });
});

it("a agência libera; o cliente publica, vê, retira e salva o visual; ninguém mais", async () => {
  await t.isolado(async () => {
    await habilitar();
    const { donoA, clienteA, designerA, donoB } = c.pessoas;
    // só quem configura (com clientes.editar) libera
    await expect(
      t.como(clienteA, c.agA, (q) =>
        q("select definir_cliente_opera_assinatura($1, true)", [
          c.clientes.agroSul,
        ]),
      ),
    ).rejects.toThrow(/permissão/);
    await t.persistente(
      donoA,
      c.agA,
      "select definir_cliente_opera_assinatura($1, true)",
      [c.clientes.agroSul],
    );

    await t.persistente(clienteA, c.agA, inserir, [c.agA, c.clientes.agroSul]);
    expect(await t.contar(clienteA, c.agA, fila)).toBe(1);
    await t.persistente(
      clienteA,
      c.agA,
      "select salvar_visual_assinatura_cliente($1, '', 'Rodapé novo', '#ffffff', 'nenhuma', 'editorial', '')",
      [c.clientes.agroSul],
    );
    const { rows } = await t.db.query(
      "select rodape, habilitada, cliente_opera from assinaturas_email",
    );
    expect(rows[0]).toMatchObject({
      rodape: "Rodapé novo",
      habilitada: true,
      cliente_opera: true,
    });
    await t.persistente(clienteA, c.agA, enviar, [
      `${c.clientes.agroSul}/x/foto.png`,
    ]);
    await t.persistente(
      clienteA,
      c.agA,
      "update assinaturas_publicadas set excluido_em = now()",
    );
    expect(await t.contar(clienteA, c.agA, fila)).toBe(0);

    // outra empresa da mesma agência continua de fora
    await expect(
      t.como(clienteA, c.agA, (q) => q(inserir, [c.agA, c.clientes.aurora])),
    ).rejects.toThrow(/row-level security/);
    for (const [ator, agencia] of [
      [donoB, c.agB],
      [designerA, c.agA],
    ] as const) {
      await expect(
        t.como(ator, agencia, (q) =>
          q(enviar, [`${c.clientes.agroSul}/y/foto.png`]),
        ),
      ).rejects.toThrow(/row-level security/);
    }
  });
});

it("desligar a liberação tira o acesso do cliente de novo", async () => {
  await t.isolado(async () => {
    await habilitar();
    const { donoA, clienteA } = c.pessoas;
    await t.persistente(
      donoA,
      c.agA,
      "select definir_cliente_opera_assinatura($1, true)",
      [c.clientes.agroSul],
    );
    await t.persistente(clienteA, c.agA, inserir, [c.agA, c.clientes.agroSul]);
    await t.persistente(
      donoA,
      c.agA,
      "select definir_cliente_opera_assinatura($1, false)",
      [c.clientes.agroSul],
    );
    expect(await t.contar(clienteA, c.agA, fila)).toBe(0);
    await expect(
      t.como(clienteA, c.agA, (q) => q(inserir, [c.agA, c.clientes.agroSul])),
    ).rejects.toThrow(/row-level security/);
  });
});
