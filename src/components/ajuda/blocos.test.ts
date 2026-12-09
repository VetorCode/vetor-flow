import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ARTIGOS, type Bloco } from "@/lib/ajuda";
import { Blocos } from "./blocos";

const desenhar = (blocos: Bloco[]) =>
  renderToStaticMarkup(createElement(Blocos, { blocos }));

describe("Blocos", () => {
  it("desenha todos os artigos sem erro", () => {
    for (const a of ARTIGOS) {
      expect(desenhar(a.blocos).length, a.slug).toBeGreaterThan(50);
    }
  });

  it("numera os passos e destaca dica e aviso", () => {
    const html = desenhar([
      { t: "passos", itens: ["Um", "Dois"] },
      { t: "dica", texto: "Vale a pena" },
      { t: "aviso", texto: "Cuidado" },
    ]);
    expect(html).toContain(">1<");
    expect(html).toContain(">2<");
    expect(html).toContain("Dica: ");
    expect(html).toContain("Atenção: ");
  });
});
