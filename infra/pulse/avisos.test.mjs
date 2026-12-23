import test from "node:test";
import assert from "node:assert/strict";
import { enviar, formatar } from "./avisos.mjs";
const env = {
  PULSE_EVO_URL: "https://example.invalid",
  PULSE_EVO_KEY: "teste",
  PULSE_WHATSAPP_DESTINO: "5500000000000",
};
const item = {
  pedido: crypto.randomUUID(),
  numero: 42,
  cliente: "Lukre",
  solicitante: "Marcos Paulo",
  resumo: "Revisar legenda do carrossel",
  texto: "privado",
  number: "outro",
};
test("aviso usa destino configurado e link direto sem conteúdo da conversa", async () => {
  let payload;
  const estado = await enviar(item, env, async (url, op) => {
    payload = { url, body: JSON.parse(op.body) };
    return Response.json({ key: { id: "aceito" } }, { status: 201 });
  });
  assert.equal(estado, "enviado");
  assert.deepEqual(payload, {
    url: "https://example.invalid/message/sendText/whatchdog",
    body: {
      number: env.PULSE_WHATSAPP_DESTINO,
      linkPreview: false,
      text: `📥 *Novo pedido recebido*

*Lukre*
Revisar legenda do carrossel

👤 Solicitante: Marcos Paulo
📋 Pedido: #042

*Acessar pedido ↓*
https://flow.vetordigital.com.br/r/42-${item.pedido.slice(0, 8)}

_Vetor Pulse_`,
    },
  });
});
test("só repete falhas com recusa explícita ou sem conexão", async () => {
  for (const [status, esperado] of [
    [429, "pendente"],
    [401, "erro"],
    [500, "incerto"],
    [200, "incerto"],
  ]) {
    assert.equal(
      await enviar(item, env, async () => Response.json({}, { status })),
      esperado,
    );
  }
  assert.equal(
    await enviar(item, env, async () => {
      throw new Error("timeout");
    }),
    "incerto",
  );
  await assert.rejects(enviar(item, {}, async () => assert.fail()));
});

test("formata urgência, prazo e protege a estrutura da mensagem", () => {
  const texto = formatar({
    ...item,
    urgente: true,
    prazo: new Date(2027, 0, 1),
    cliente: "*Lukre*\nhttps://exemplo.com",
    resumo: "A".repeat(161),
  });
  assert.match(texto, /^🔴 \*Pedido urgente\*/);
  assert.match(texto, /Prazo solicitado: 01\/01\/2027/);
  assert.equal(texto.split("\n")[3], "A".repeat(159) + "…");
  assert.equal(texto.match(/https:/g).length, 1);
});
