import { expect, it, vi } from "vitest";
import { GET } from "./route";
const consulta = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ is: () => ({ maybeSingle: consulta }) }) }),
    }),
  }),
}));
const abrir = (codigo: string) =>
  GET(new Request("https://example.org/r/" + codigo), {
    params: Promise.resolve({ codigo }),
  });
it("redireciona apenas para o pedido visível com o mesmo prefixo", async () => {
  const id = "12345678-1234-4123-8123-123456789012";
  consulta.mockResolvedValue({ data: { id } });
  const resposta = await abrir("32-12345678");
  expect(resposta.status).toBe(307);
  expect(resposta.headers.get("location")).toBe("/pedidos/" + id);
  expect(resposta.headers.get("cache-control")).toContain("no-store");
  expect((await abrir("32-abcd0000")).status).toBe(404);
  consulta.mockResolvedValue({ data: null });
  expect((await abrir("32-12345678")).status).toBe(404);
  consulta.mockResolvedValue({ error: true });
  expect((await abrir("32-12345678")).status).toBe(503);
  expect((await abrir("0-12345678")).status).toBe(404);
});
