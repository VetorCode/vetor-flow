import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assinaturaValida } = await import("./ia-reuniao");

const segredo = `whsec_${Buffer.from("chave-de-teste").toString("base64")}`;
function assinar(id: string, ts: string, corpo: string) {
  const v = createHmac("sha256", Buffer.from("chave-de-teste"))
    .update(`${id}.${ts}.${corpo}`)
    .digest("base64");
  return `v1,${v}`;
}
const agora = () => String(Math.floor(Date.now() / 1000));

describe("assinatura do aviso do Recall", () => {
  const corpo = '{"event":"bot.done"}';
  it("aceita a assinatura certa, também entre várias", () => {
    const ts = agora();
    const h = new Headers({
      "webhook-id": "msg_1",
      "webhook-timestamp": ts,
      "webhook-signature": `v1,AAAA ${assinar("msg_1", ts, corpo)}`,
    });
    expect(assinaturaValida(segredo, h, corpo)).toBe(true);
  });
  it("recusa corpo alterado, segredo errado, aviso velho ou sem cabeçalhos", () => {
    const ts = agora();
    const sig = assinar("msg_1", ts, corpo);
    const h = new Headers({
      "webhook-id": "msg_1",
      "webhook-timestamp": ts,
      "webhook-signature": sig,
    });
    expect(assinaturaValida(segredo, h, '{"event":"outro"}')).toBe(false);
    expect(
      assinaturaValida(
        "whsec_" + Buffer.from("outra").toString("base64"),
        h,
        corpo,
      ),
    ).toBe(false);
    const velho = String(Math.floor(Date.now() / 1000) - 3600);
    const h2 = new Headers({
      "webhook-id": "msg_1",
      "webhook-timestamp": velho,
      "webhook-signature": assinar("msg_1", velho, corpo),
    });
    expect(assinaturaValida(segredo, h2, corpo)).toBe(false);
    expect(assinaturaValida(segredo, new Headers(), corpo)).toBe(false);
  });
});
