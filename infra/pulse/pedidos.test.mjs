import test from "node:test";
import assert from "node:assert/strict";
import pedidos from "./pedidos.cjs";

const mensagens = [
  "Qual ajuste falta no cartaz?",
  "O endereço ainda é o antigo",
  "Criem um banner",
].map((texto, i) => ({
  texto,
  id: i,
  externa_id: String(i),
  participante_id: i,
  papel: ["operacao_vetor", "stakeholder", "cliente"][i],
}));
const dados = pedidos.preparar(mensagens, [0, 1, 2], []);
const pedido = {
  tipo: "pedido",
  modo: "explicito",
  linha: 3,
  situacao: "novo",
  evidencia: "Criem um banner",
  resumo: "Criar um banner",
  confianca: 0.96,
};
const inferido = {
  ...pedido,
  linha: 2,
  modo: "inferido",
  resumo: "Corrigir o endereço no cartaz",
  evidencia: "O endereço ainda é o antigo",
  apoio: { linha: 1, trecho: "ajuste falta no cartaz" },
};
const selecionar = (eventos, bloco = dados) =>
  pedidos.selecionar(JSON.stringify({ eventos }), bloco);

test("aceita pedido explícito e sinaliza inferência com apoio independente", () => {
  const r = selecionar([pedido, inferido]);
  assert.equal(r.length, 2);
  assert.match(r[1].resumo, /^Possível pedido/);
});
test("a equipe só fornece contexto mesmo se o modelo insistir", () => {
  assert.deepEqual(
    selecionar([{ ...pedido, linha: 1, evidencia: mensagens[0].texto }]),
    [],
  );
  for (const tipo of [
    "prazo",
    "decisao",
    "aprovacao",
    "elogio",
    "bloqueio",
    "risco",
    "mudanca_escopo",
    "reclamacao",
  ])
    assert.deepEqual(selecionar([{ ...pedido, tipo }]), []);
});
test("recusa inferência isolada, apoio inventado ou bloco incompleto", () => {
  for (const apoio of [
    null,
    { linha: 2, trecho: "antigo" },
    { linha: 1, trecho: "texto inventado" },
  ])
    assert.deepEqual(selecionar([{ ...inferido, apoio }]), []);
  assert.deepEqual(selecionar([inferido], { ...dados, incompleto: true }), []);
  assert.deepEqual(selecionar([{ ...inferido, confianca: 0.89 }]), []);
});
test("não repete pedidos, não reabre trabalho em andamento e não troca evidências", () => {
  assert.equal(selecionar([pedido, pedido]).length, 1);
  assert.deepEqual(
    selecionar([pedido], {
      ...dados,
      existentes: [{ resumo: "CRIAR UM BANNER." }],
    }),
    [],
  );
  assert.deepEqual(selecionar([{ ...pedido, situacao: "em_andamento" }]), []);
  assert.throws(() =>
    selecionar([{ ...pedido, evidencia: mensagens[0].texto }]),
  );
});

test("urgência exige decisão contextual e prova literal sem negação", () => {
  for (const [texto, urgente, esperado] of [
    ["Criem um banner urgente", true, true],
    ["Criem um banner urgente", false, false],
    ["Criem um banner hoje", true, false],
    ["Criem um banner, não é urgente", true, false],
    ["Criem um banner sem urgência", true, false],
  ]) {
    const bloco = pedidos.preparar([{ ...mensagens[2], texto }], [2], []);
    assert.equal(
      selecionar([{ ...pedido, linha: 1, evidencia: texto, urgente }], bloco)[0]
        .urgente,
      esperado,
    );
  }
});
