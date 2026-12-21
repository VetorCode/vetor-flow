import test from "node:test";
import assert from "node:assert/strict";
import identificarEquipe from "./equipe.cjs";

const membro = { numero: "5562900001234", nome: "Teste", papel: "cs_vetor" };

test("reconhece o telefone com ou sem nono dígito e ignora outros identificadores", () => {
  const buscar = identificarEquipe(JSON.stringify([membro]));
  for (const jid of ["5562900001234@s.whatsapp.net", "556200001234:3@s.whatsapp.net"]) {
    assert.deepEqual(buscar(jid), { nome: "Teste", papel: "cs_vetor" });
  }
  for (const jid of ["5562900001234@lid", "5562900001234@g.us", "5511900001234@s.whatsapp.net"]) {
    assert.equal(buscar(jid), undefined);
  }
});

test("recusa números ambíguos e configuração vazia", () => {
  assert.throws(() => identificarEquipe(JSON.stringify([membro, { ...membro, numero: "556200001234" }])));
  assert.throws(() => identificarEquipe("[]"));
});
