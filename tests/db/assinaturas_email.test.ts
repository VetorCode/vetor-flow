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
  // A empresa nasce liberada (assinaturas_do_cliente.test.ts cobre isso); aqui o ponto de partida é sem configuração.
  await t.db.query("delete from assinaturas_email");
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
    const { rows } = await t.db.query("select ator_id, depois from atividades where tabela = 'assinaturas_email' and ator_id is not null");
    expect(rows).toEqual([{ ator_id: donoA.id, depois: { cliente_id: args[0], habilitada: true } }]);
    await t.db.query("update clientes set status = 'pausado' where id = $1", [args[0]]);
    expect(await t.contar(clienteA, c.agA, consulta)).toBe(0);
    await expect(t.como(donoA, c.agA, (q) => q(salvar, args))).rejects.toThrow(/row-level security/);
    await expect(t.persistente(donoA, c.agA, "update assinaturas_email set habilitada = false where cliente_id = $1 returning id", [args[0]])).resolves.toHaveLength(1);
  });
});

it("publica e troca o modelo da empresa sem expor configuração de outra empresa", async () => {
  await t.isolado(async () => {
    const cliente = c.clientes.agroSul;
    const modelo = "select salvar_modelo_assinatura_email($1, $2, $3, $4, $5, $6, $7)";
    const ler = "select habilitada, fundo_modelo, textura_modelo from assinaturas_email";
    const { atendA, clienteA, designerA, donoB } = c.pessoas;

    await t.persistente(atendA, c.agA, modelo, [cliente, "", "", "", true, "#e5f0e6", "contorno"]);
    expect(await t.como(clienteA, c.agA, (q) => q(ler))).toEqual([
      { habilitada: true, fundo_modelo: "#e5f0e6", textura_modelo: "contorno" },
    ]);
    await t.persistente(atendA, c.agA, modelo, [cliente, "", "", "", null, "#fff4d9", "padrao"]);
    expect(await t.como(clienteA, c.agA, (q) => q(ler))).toEqual([
      { habilitada: true, fundo_modelo: "#fff4d9", textura_modelo: "padrao" },
    ]);
    expect(await t.como(donoB, c.agB, (q) => q(ler))).toEqual([]);
    await expect(t.como(designerA, c.agA, (q) => q(modelo, [cliente, "", "", "", true, "#ffffff", "nenhuma"])))
      .rejects.toThrow(/row-level security/);
    await expect(t.como(atendA, c.agA, (q) => q(modelo, [cliente, "", "", "", null, "#fff4d9", "inválida"])))
      .rejects.toThrow(/check constraint/);
  });
});

it("salva modelo e cor de destaque, com padrão para quem já estava publicado", async () => {
  await t.isolado(async () => {
    const cliente = c.clientes.agroSul;
    const visual = "select salvar_visual_assinatura_email($1, $2, $3, $4, $5, $6, $7, $8, $9)";
    const ler = "select habilitada, layout_modelo, cor_destaque from assinaturas_email";
    const { atendA, clienteA, designerA, donoB } = c.pessoas;
    const base = [cliente, "", "", ""];

    await t.persistente(atendA, c.agA, salvar, [...base, "", true]);
    expect(await t.como(clienteA, c.agA, (q) => q(ler))).toEqual([
      { habilitada: true, layout_modelo: "editorial", cor_destaque: "" },
    ]);
    await t.persistente(atendA, c.agA, visual, [...base, null, "#ffffff", "nenhuma", "faixa", "#244b48"]);
    expect(await t.como(clienteA, c.agA, (q) => q(ler))).toEqual([
      { habilitada: true, layout_modelo: "faixa", cor_destaque: "#244b48" },
    ]);
    expect(await t.como(donoB, c.agB, (q) => q(ler))).toEqual([]);
    for (const ator of [designerA, clienteA]) {
      await expect(t.como(ator, c.agA, (q) => q(visual, [...base, true, "#ffffff", "nenhuma", "cartao", ""])))
        .rejects.toThrow(/row-level security/);
    }
    for (const [layout, cor] of [["outro", ""], ["cartao", "verde"]]) {
      await expect(t.como(atendA, c.agA, (q) => q(visual, [...base, null, "#ffffff", "nenhuma", layout, cor])))
        .rejects.toThrow(/check constraint/);
    }
  });
});
