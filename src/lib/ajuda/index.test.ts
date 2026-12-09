import { describe, expect, it } from "vitest";
import {
  ARTIGOS,
  CATEGORIAS,
  PERGUNTAS,
  buscar,
  indiceDeBusca,
  normalizar,
  obterArtigo,
  publicoDoCargo,
  textoDoArtigo,
} from "./index";

describe("conteúdo da Central de Ajuda", () => {
  it("não repete slug de artigo nem id de pergunta", () => {
    const slugs = ARTIGOS.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const ids = PERGUNTAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("slugs só têm letras minúsculas, números e hífen", () => {
    for (const a of ARTIGOS) expect(a.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("todo artigo e pergunta aponta para uma categoria do mesmo público", () => {
    for (const a of ARTIGOS) {
      const c = CATEGORIAS.find((x) => x.id === a.categoria);
      expect(c, a.slug).toBeDefined();
      expect(c?.publico, a.slug).toBe(a.publico);
    }
    for (const p of PERGUNTAS) {
      const c = CATEGORIAS.find((x) => x.id === p.categoria);
      expect(c, p.id).toBeDefined();
      expect(c?.publico, p.id).toBe(p.publico);
    }
  });

  it("links 'veja' e 'artigo' apontam para artigos que existem e do mesmo público", () => {
    for (const a of ARTIGOS) {
      for (const v of a.veja ?? []) {
        const alvo = obterArtigo(v);
        expect(alvo, `${a.slug} → ${v}`).toBeDefined();
        // conteúdo do cliente nunca manda para conteúdo da equipe
        if (a.publico === "cliente")
          expect(alvo?.publico, `${a.slug} → ${v}`).toBe("cliente");
      }
    }
    for (const p of PERGUNTAS) {
      if (!p.artigo) continue;
      const alvo = obterArtigo(p.artigo);
      expect(alvo, `${p.id} → ${p.artigo}`).toBeDefined();
      if (p.publico === "cliente")
        expect(alvo?.publico, `${p.id} → ${p.artigo}`).toBe("cliente");
    }
  });

  it("todo artigo tem conteúdo, resumo e tempo de leitura", () => {
    for (const a of ARTIGOS) {
      expect(a.blocos.length, a.slug).toBeGreaterThan(0);
      expect(a.resumo.length, a.slug).toBeGreaterThan(10);
      expect(a.minutos, a.slug).toBeGreaterThan(0);
      expect(textoDoArtigo(a).length, a.slug).toBeGreaterThan(40);
    }
  });

  it("toda categoria tem ao menos um artigo", () => {
    for (const c of CATEGORIAS) {
      expect(
        ARTIGOS.some((a) => a.categoria === c.id),
        c.id,
      ).toBe(true);
    }
  });

  it("o público de cliente não vê conteúdo da equipe", () => {
    expect(publicoDoCargo("cliente")).toBe("cliente");
    expect(publicoDoCargo("equipe")).toBe("equipe");
    expect(publicoDoCargo(undefined)).toBe("cliente");
    const indice = indiceDeBusca("cliente");
    const equipe = new Set(
      ARTIGOS.filter((a) => a.publico === "equipe").map(
        (a) => `/ajuda/${a.slug}`,
      ),
    );
    for (const i of indice) expect(equipe.has(i.href), i.href).toBe(false);
  });

  it("a equipe também lê o conteúdo do portal, para orientar o cliente", () => {
    const hrefs = indiceDeBusca("equipe").map((i) => i.href);
    expect(hrefs).toContain("/ajuda/portal-aprovar");
    expect(hrefs).toContain("/ajuda/triar-pedido");
  });
});

describe("busca", () => {
  const indice = indiceDeBusca("equipe");

  it("ignora acento e caixa", () => {
    expect(normalizar("Configurações")).toBe("configuracoes");
    expect(buscar("CONFIGURACOES", indice).length).toBeGreaterThan(0);
  });

  it("acha o artigo certo pelo título", () => {
    const r = buscar("triar pedido", indice);
    expect(r[0]?.href).toBe("/ajuda/triar-pedido");
  });

  it("acha pelo conteúdo, não só pelo título", () => {
    const r = buscar("Empurrar prazos", indice);
    expect(r.some((i) => i.href === "/ajuda/contrato-de-projeto")).toBe(true);
  });

  it("exige todas as palavras e devolve vazio sem termo", () => {
    expect(buscar("", indice)).toEqual([]);
    expect(buscar("xyzxyz inexistente", indice)).toEqual([]);
  });
});
