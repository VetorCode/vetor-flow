import { afterAll, beforeAll, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const t = bancoDeTeste();
let c: Cenario;
const consulta = "select cliente_id, habilitada from assinaturas_email order by cliente_id";
const salvar = "select salvar_assinatura_email($1, $2, $3, $4, $5, $6)";

beforeAll(async () => {
  await t.iniciar();
  c = await criarCenario(t.db);
});
afterAll(() => t.encerrar());

it("começa desabilitada, publica e oculta a mesma configuração", async () => {
  await t.isolado(async () => {
    const { atendA, clienteA } = c.pessoas;
    const valores = [c.clientes.agroSul, "", "", "", ""];
    await t.persistente(atendA, c.agA, salvar, [...valores, null]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(0);
    await t.persistente(atendA, c.agA, salvar, [...valores, true]);
    expect(await t.como(clienteA, c.agA, (q) => q(consulta))).toEqual([
      { cliente_id: c.clientes.agroSul, habilitada: true },
    ]);
    await t.persistente(atendA, c.agA, salvar, [...valores, null]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(1);
    await t.persistente(atendA, c.agA, "update assinaturas_email set habilitada = false where cliente_id = $1", [valores[0]]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(0);
    expect(await t.contar(atendA, c.agA, consulta)).toBe(1);
  });
});

it("isola as empresas de uma agência, as outras agências e vínculos revogados", async () => {
  await t.isolado(async () => {
    const { donoA, donoB, clienteA, semVinculo } = c.pessoas;
    for (const id of [c.clientes.agroSul, c.clientes.aurora]) {
      await t.persistente(donoA, c.agA, salvar, [id, "", "", "", "", true]);
    }
    await t.persistente(donoB, c.agB, salvar, [c.clientes.clienteB, "", "", "", "", true]);
    expect(await t.como(clienteA, c.agA, (q) => q(consulta))).toEqual([
      { cliente_id: c.clientes.agroSul, habilitada: true },
    ]);
    expect(await t.contar(clienteA, c.agB, consulta)).toBe(0);
    expect(await t.contar(semVinculo, c.agA, consulta)).toBe(0);
    await expect(t.contar(null, null, consulta)).rejects.toThrow(/permission denied/);
    await t.db.query("update acessos_cliente set excluido_em = now() where pessoa_id = $1", [clienteA.id]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(0);
  });
});

it("bloqueia gravação por cliente, equipe sem permissão e atendimento fora do escopo", async () => {
  await t.isolado(async () => {
    const { atendA, designerA, clienteA } = c.pessoas;
    const args = [c.clientes.agroSul, "", "", "", "", true];
    const podeConfigurar = "select pode_configurar_assinatura_email($1) as pode";
    expect(await t.como(atendA, c.agA, (q) => q(podeConfigurar, [args[0]]))).toEqual([{ pode: true }]);
    for (const ator of [clienteA, designerA]) {
      await expect(t.como(ator, c.agA, (q) => q(salvar, args))).rejects.toThrow(/row-level security/);
    }
    await t.db.query("update cliente_equipe set excluido_em = now() where cliente_id = $1 and pessoa_id = $2", [args[0], atendA.id]);
    expect(await t.como(atendA, c.agA, (q) => q(podeConfigurar, [args[0]]))).toEqual([{ pode: false }]);
    await expect(t.como(atendA, c.agA, (q) => q(salvar, args))).rejects.toThrow(/row-level security/);
  });
});

it("o banco recusa logo de outro domínio mesmo com escrita autorizada", async () => {
  await expect(t.como(c.pessoas.donoA, c.agA, (q) => q(salvar, [
    c.clientes.agroSul, "https://empresa.example/", "https://outra.example/logo.png", "", "", true,
  ]))).rejects.toThrow(/check constraint/);
});

it("oculta empresa inativa, rejeita ativação fora da regra e audita sem o rodapé", async () => {
  await t.isolado(async () => {
    const { donoA, clienteA } = c.pessoas;
    const args = [c.clientes.agroSul, "", "", "", "Texto reservado ao modelo", true];
    await t.persistente(donoA, c.agA, salvar, args);
    const { rows } = await t.db.query("select ator_id, depois from atividades where tabela = 'assinaturas_email'");
    expect(rows).toEqual([{ ator_id: donoA.id, depois: { cliente_id: args[0], habilitada: true } }]);
    await t.db.query("update clientes set status = 'pausado' where id = $1", [args[0]]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(0);
    await expect(t.como(donoA, c.agA, (q) => q(salvar, args))).rejects.toThrow(/row-level security/);
    await expect(t.persistente(donoA, c.agA, "update assinaturas_email set habilitada = false where cliente_id = $1 returning id", [args[0]])).resolves.toHaveLength(1);
  });
});
