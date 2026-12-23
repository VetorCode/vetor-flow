import { describe, expect, it } from "vitest";
import {
  enderecoDoAviso,
  escaparHtml,
  montarEmail,
} from "./avisos-email-corpo";

describe("avisos por e-mail", () => {
  it("escapa HTML no título e no texto", () => {
    expect(escaparHtml('<b>"a" & b</b>')).toBe(
      "&lt;b&gt;&quot;a&quot; &amp; b&lt;/b&gt;",
    );
    const { html, text } = montarEmail(
      { titulo: "<script>x</script>", texto: "a & b" },
      "https://x.com/p?a=1&b=2",
      "Marina Costa",
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("Olá, Marina!");
    expect(html).toContain("a &amp; b");
    expect(text).toContain("Abrir: https://x.com/p?a=1&b=2");
  });
  it("monta o endereço certo para equipe e para cliente", () => {
    expect(
      enderecoDoAviso("https://f.com/", {
        tipo: "sua_vez",
        pedido_id: "p",
        peca_id: "c",
        tarefa_id: "t",
      }),
    ).toBe("https://f.com/pedidos/p?peca=c&etapa=t");
    expect(
      enderecoDoAviso("https://f.com", {
        tipo: "versao_enviada",
        pedido_id: "p",
        peca_id: "c",
        tarefa_id: null,
      }),
    ).toBe("https://f.com/portal/pecas/c");
    // o cliente nunca recebe link da equipe (daria 404)
    expect(
      enderecoDoAviso(
        "https://f.com",
        { tipo: "sua_vez", pedido_id: "p", peca_id: "c", tarefa_id: "t" },
        true,
      ),
    ).toBe("https://f.com/");
  });
});
