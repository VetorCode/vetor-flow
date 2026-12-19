import { describe, expect, it } from "vitest";
import {
  colunasDoKanban,
  enderecoProducao,
  filtrosAtivos,
  gradeDoMes,
  iniciais,
  lerFiltros,
  nomeDoMes,
  somarMeses,
} from "./producao";

const ID = "3f2b8c1e-7a4d-4b9e-9c61-0d5a2e8f7b13";

describe("filtros da produção", () => {
  it("sem parâmetros, usa o padrão: tabela, em andamento", () => {
    expect(lerFiltros({})).toMatchObject({
      vista: "tabela",
      status: "abertas",
      cliente: null,
      q: "",
      cal: "pub",
    });
  });

  it("aceita valores válidos e descarta o resto", () => {
    const f = lerFiltros({
      vista: "kanban",
      cliente: ID,
      responsavel: "eu",
      status: "atrasadas",
      prioridade: "urgente",
      formato: ID,
      q: "  natal  ",
      mes: "2026-12",
      cal: "prazo",
      etapa: "Design",
    });
    expect(f).toEqual({
      vista: "kanban",
      cliente: ID,
      responsavel: "eu",
      etapa: "Design",
      status: "atrasadas",
      prioridade: "urgente",
      formato: ID,
      q: "natal",
      mes: "2026-12",
      cal: "prazo",
      servico: null,
      tema: null,
      tipo: null,
      plataforma: null,
      marca: null,
      semestre: null,
      bimestre: null,
      vistaEscolhida: true,
    });
    const ruim = lerFiltros({
      vista: "mapa",
      cliente: "x'; drop",
      responsavel: "todos",
      status: "?",
      prioridade: "máxima",
      mes: "2026-13",
      cal: "x",
    });
    expect(ruim).toMatchObject({
      vista: "tabela",
      cliente: null,
      responsavel: null,
      status: "abertas",
      prioridade: null,
      mes: null,
      cal: "pub",
    });
  });

  it("filtra por marca e descarta valor inválido", () => {
    const f = lerFiltros({ marca: ID });
    expect(f.marca).toBe(ID);
    expect(lerFiltros({ marca: "x'; drop" }).marca).toBeNull();
    expect(enderecoProducao(f)).toBe(`/producao?marca=${ID}`);
    expect(filtrosAtivos(f)).toBe(1);
  });

  it("filtra por tema, plataforma e semestre, descartando o inválido", () => {
    const f = lerFiltros({
      tema: ID,
      plataforma: "  Instagram ",
      semestre: "2027-1",
    });
    expect(f).toMatchObject({
      tema: ID,
      plataforma: "Instagram",
      semestre: "2027-1",
    });
    expect(lerFiltros({ tema: "x", semestre: "2027-3" })).toMatchObject({
      tema: null,
      semestre: null,
    });
    expect(enderecoProducao(f)).toBe(
      `/producao?tema=${ID}&plataforma=Instagram&semestre=2027-1`,
    );
    expect(filtrosAtivos(f)).toBe(3);
  });

  it("filtra por bimestre e sabe se a visão foi escolhida", () => {
    expect(lerFiltros({ bimestre: "2027-1" }).bimestre).toBe("2027-1");
    expect(lerFiltros({ bimestre: "2027-7" }).bimestre).toBeNull();
    expect(lerFiltros({}).vistaEscolhida).toBe(false);
    expect(lerFiltros({ vista: "kanban" }).vistaEscolhida).toBe(true);
  });

  it("filtra por tipo de demanda e mantém o filtro no endereço", () => {
    expect(lerFiltros({ servico: ID }).servico).toBe(ID);
    expect(lerFiltros({ servico: "x'; drop" }).servico).toBeNull();
    expect(enderecoProducao(lerFiltros({ servico: ID }))).toBe(
      `/producao?vista=tabela&servico=${ID}`,
    );
  });

  it("responsável pode ser uma pessoa, eu ou sem responsável", () => {
    expect(lerFiltros({ responsavel: ID }).responsavel).toBe(ID);
    expect(lerFiltros({ responsavel: "sem" }).responsavel).toBe("sem");
  });

  it("limita o tamanho da busca e da etapa", () => {
    expect(lerFiltros({ q: "a".repeat(200) }).q).toHaveLength(80);
    expect(lerFiltros({ etapa: "e".repeat(200) }).etapa).toHaveLength(80);
  });

  it("monta o endereço sem repetir o que é padrão", () => {
    const base = lerFiltros({});
    expect(enderecoProducao(base)).toBe("/producao");
    expect(enderecoProducao(base, { vista: "kanban" })).toBe(
      "/producao?vista=kanban",
    );
    const f = lerFiltros({ vista: "calendario", cliente: ID, mes: "2026-12" });
    expect(enderecoProducao(f, { mes: "2027-01" })).toBe(
      `/producao?vista=calendario&cliente=${ID}&mes=2027-01`,
    );
    expect(
      enderecoProducao(f, { cliente: null, mes: null, vista: "tabela" }),
    ).toBe("/producao");
  });

  it("conta os filtros ligados, sem contar a visão", () => {
    expect(filtrosAtivos(lerFiltros({ vista: "kanban" }))).toBe(0);
    expect(
      filtrosAtivos(lerFiltros({ cliente: ID, q: "x", status: "todas" })),
    ).toBe(3);
  });
});

describe("colunas do kanban", () => {
  it("ordem do fluxo, repetindo uma etapa só uma vez, e etapas antigas no fim", () => {
    const config = [
      { titulo: "Atendimento", ordem: 1 },
      { titulo: "Briefing", ordem: 2 },
      { titulo: "Conteúdo", ordem: 3 },
      { titulo: "Aprovação interna", ordem: 4 },
      { titulo: "Design", ordem: 5 },
      { titulo: "Aprovação interna", ordem: 6 },
      { titulo: "Edição", ordem: 5 },
      { titulo: "Aprovação do cliente", ordem: 7 },
      { titulo: "Atendimento", ordem: 1 },
    ];
    expect(
      colunasDoKanban(config, ["Texto", "Design", "Texto", "Arte"]),
    ).toEqual([
      "Atendimento",
      "Briefing",
      "Conteúdo",
      "Aprovação interna",
      "Design",
      "Edição",
      "Aprovação do cliente",
      "Texto",
      "Arte",
    ]);
  });
});

describe("calendário", () => {
  it("nomes e navegação de mês", () => {
    expect(nomeDoMes("2026-12")).toBe("dezembro de 2026");
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2026-01", -1)).toBe("2025-12");
    expect(somarMeses("2026-03", 0)).toBe("2026-03");
  });

  it("grade de semanas, domingo a sábado, completando com os meses vizinhos", () => {
    const g = gradeDoMes("2026-12"); // 1º de dezembro de 2026 é terça-feira
    expect(g[0][0]).toEqual({ data: "2026-11-29", doMes: false });
    expect(g[0][2]).toEqual({ data: "2026-12-01", doMes: true });
    expect(g.every((s) => s.length === 7)).toBe(true);
    const ultimo = g[g.length - 1];
    expect(ultimo[6].data).toBe("2027-01-02"); // 31/12 é quinta
    expect(g.flat().filter((d) => d.doMes)).toHaveLength(31);
  });

  it("fevereiro que começa no domingo cabe em 4 semanas", () => {
    expect(gradeDoMes("2026-02")).toHaveLength(4); // 1º de fev/2026 é domingo e tem 28 dias
  });
});

describe("iniciais", () => {
  it("primeira e última", () => {
    expect(iniciais("Ana Paula Souza")).toBe("AS");
    expect(iniciais("Bruno")).toBe("B");
    expect(iniciais("  ")).toBe("?");
  });
});
