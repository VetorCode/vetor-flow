import { afterAll, beforeAll, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
let c: Cenario;
const inserir = "insert into assinaturas_publicadas (agencia_id, cliente_id, nome, email, conteudo) values ($1, $2, 'Ana', 'ana@empresa.example', '{}')";
const fila = "select cliente_id from assinaturas_publicadas where excluido_em is null";
const enviar = "insert into storage.objects (bucket_id, name) values ('assinaturas', $1)";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(t.db);
  // A empresa nasce liberada (assinaturas_do_cliente.test.ts cobre isso); aqui o ponto de partida é sem configuração.
  await t.db.query("delete from assinaturas_email");
});
afterAll(() => t.encerrar());

it("acumula assinaturas do mesmo cliente e retira da fila sem apagar", async () => {
  await t.isolado(async () => {
    const { atendA } = c.pessoas;
    const alvo = [c.agA, c.clientes.agroSul];
    await t.persistente(atendA, c.agA, inserir, alvo);
    await t.persistente(atendA, c.agA, inserir, alvo);
    expect(await t.contar(atendA, c.agA, fila)).toBe(2);
    await t.persistente(atendA, c.agA, "update assinaturas_publicadas set excluido_em = now() where id = (select id from assinaturas_publicadas limit 1)");
    expect(await t.contar(atendA, c.agA, fila)).toBe(1);
    expect((await t.db.query("select 1 from assinaturas_publicadas")).rowCount).toBe(2);
    const { rows } = await t.db.query("select depois from atividades where tabela = 'assinaturas_publicadas'");
    expect(rows).toHaveLength(3);
    expect(JSON.stringify(rows)).not.toContain("ana@");
  });
});

it("isola agências e recusa cliente, designer e visitante", async () => {
  await t.isolado(async () => {
    const { donoA, donoB, clienteA, designerA } = c.pessoas;
    const alvo = [c.agA, c.clientes.agroSul];
    await t.persistente(donoA, c.agA, inserir, alvo);
    for (const [ator, agencia] of [[donoB, c.agB], [clienteA, c.agA], [designerA, c.agA]] as const) {
      expect(await t.contar(ator, agencia, fila)).toBe(0);
      await expect(t.como(ator, agencia, (q) => q(inserir, alvo))).rejects.toThrow(/row-level security/);
    }
    await expect(t.contar(null, null, fila)).rejects.toThrow(/permission denied/);
  });
});

it("não deixa alterar o conteúdo já publicado nem apagar a linha", async () => {
  await t.isolado(async () => {
    const { donoA } = c.pessoas;
    await t.persistente(donoA, c.agA, inserir, [c.agA, c.clientes.agroSul]);
    await expect(t.como(donoA, c.agA, (q) => q("update assinaturas_publicadas set email = 'outro@x.example'"))).rejects.toThrow(/permission denied/);
    await expect(t.como(donoA, c.agA, (q) => q("delete from assinaturas_publicadas"))).rejects.toThrow(/permission denied/);
  });
});

it("só a equipe do cliente envia imagens, e ninguém lista o bucket", async () => {
  await t.isolado(async () => {
    const { atendA, donoB, clienteA, designerA } = c.pessoas;
    const caminho = `${c.clientes.agroSul}/assinatura/foto.png`;
    await t.persistente(atendA, c.agA, enviar, [caminho]);
    expect(await t.contar(atendA, c.agA, "select 1 from storage.objects where bucket_id = 'assinaturas'")).toBe(0);
    for (const [ator, agencia] of [[donoB, c.agB], [clienteA, c.agA], [designerA, c.agA]] as const) {
      await expect(t.como(ator, agencia, (q) => q(enviar, [caminho]))).rejects.toThrow(/row-level security/);
    }
  });
});
