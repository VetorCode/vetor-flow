import { describe, expect, it } from "vitest";
import {
  blocoLigado,
  calcularMagicNumber,
  inicioDoMes,
  calcularGargalos,
  diasEntre,
  lerFiltrosPainel,
  normalizarBlocos,
  perfilDasPermissoes,
  resumirPorCliente,
  type Sinal,
} from "./painel";

const s = (cliente: string, codigo: string, gravidade: 1 | 2 | 3): Sinal => ({
  cliente_id: cliente,
  cliente,
  codigo,
  gravidade,
  quantidade: 1,
  detalhe: "",
});

describe("painel", () => {
  it("escolhe o perfil pelas permissões", () => {
    expect(perfilDasPermissoes(["configuracoes.editar"])).toBe("gestor");
    expect(perfilDasPermissoes(["clientes.ver_todos"])).toBe("gestor");
    expect(perfilDasPermissoes(["pedidos.triar"])).toBe("atendimento");
    expect(perfilDasPermissoes(["pedidos.criar"])).toBe("equipe");
    expect(perfilDasPermissoes([])).toBe("equipe");
  });

  it("blocos ficam ligados, salvo se desligados ou fora do perfil", () => {
    expect(blocoLigado({}, "gestor", "carga")).toBe(true);
    expect(blocoLigado({ gestor: { carga: false } }, "gestor", "carga")).toBe(
      false,
    );
    expect(blocoLigado({}, "equipe", "carga")).toBe(false);
    expect(
      blocoLigado({ gestor: { carga: false } }, "atendimento", "atencao"),
    ).toBe(true);
  });

  it("normaliza a configuração e descarta o que não conhece", () => {
    expect(
      normalizarBlocos({
        gestor: { carga: false, inventado: true, fluxo: "sim" },
        intruso: { carga: false },
      }),
    ).toEqual({ gestor: { carga: false } });
    expect(normalizarBlocos(null)).toEqual({});
  });

  it("resume por cliente, do mais arriscado ao menos", () => {
    const r = resumirPorCliente([
      s("A", "atraso", 2),
      s("B", "refacao", 3),
      s("B", "pedido_atrasado", 3),
      s("A", "cliente_sem_resposta", 1),
    ]);
    expect(r.map((x) => [x.cliente, x.nivel, x.pontos])).toEqual([
      ["B", "alto", 6],
      ["A", "medio", 3],
    ]);
    expect(r[0].sinais[0].gravidade).toBe(3);
  });

  it("lê os filtros da URL e ignora valores estranhos", () => {
    expect(lerFiltrosPainel({})).toEqual({
      cliente: null,
      gravidade: 1,
      dias: 30,
    });
    expect(
      lerFiltrosPainel({
        cliente: "3f2b8c1e-1111-4222-8333-444455556666",
        gravidade: "3",
        dias: "90",
      }),
    ).toEqual({
      cliente: "3f2b8c1e-1111-4222-8333-444455556666",
      gravidade: 3,
      dias: 90,
    });
    expect(
      lerFiltrosPainel({ cliente: "x'; drop", gravidade: "9", dias: "5" }),
    ).toEqual({
      cliente: null,
      gravidade: 1,
      dias: 30,
    });
  });

  it("gargalo: agrupa por etapa e põe as atrasadas primeiro", () => {
    const g = calcularGargalos(
      [
        {
          etapa: "Design",
          tipo: "trabalho",
          prazo: "2026-12-01",
          iniciada_em: "2026-11-28T10:00:00Z",
          pessoa_id: "a",
        },
        {
          etapa: "Design",
          tipo: "trabalho",
          prazo: null,
          iniciada_em: "2026-12-10T10:00:00Z",
          pessoa_id: null,
        },
        {
          etapa: "Aprovação do cliente",
          tipo: "aprovacao_cliente",
          prazo: null,
          iniciada_em: "2026-12-05T10:00:00Z",
          pessoa_id: null,
        },
        {
          etapa: "Revisão",
          tipo: "trabalho",
          prazo: "2026-12-20",
          iniciada_em: "2026-12-12T10:00:00Z",
          pessoa_id: "b",
        },
      ],
      "2026-12-13",
    );
    expect(g[0]).toMatchObject({
      etapa: "Design",
      total: 2,
      atrasadas: 1,
      semDono: 1,
      maisAntigaDias: 15,
    });
    const cliente = g.find((x) => x.etapa === "Aprovação do cliente")!;
    expect(cliente).toMatchObject({
      comCliente: true,
      semDono: 0,
      maisAntigaDias: 8,
    });
  });

  it("dias entre datas nunca é negativo", () => {
    expect(diasEntre("2026-12-20T10:00:00Z", "2026-12-13")).toBe(0);
    expect(diasEntre(null, "2026-12-13")).toBe(0);
  });

  it("magic number: conta peças distintas aprovadas no mês e compara com o anterior", () => {
    const r = calcularMagicNumber(
      [
        {
          peca_id: "p1",
          cliente_id: "c1",
          decidida_em: "2026-12-02T10:00:00Z",
        },
        {
          peca_id: "p1",
          cliente_id: "c1",
          decidida_em: "2026-12-05T10:00:00Z",
        },
        {
          peca_id: "p2",
          cliente_id: "c1",
          decidida_em: "2026-12-06T10:00:00Z",
        },
        {
          peca_id: "p3",
          cliente_id: "c2",
          decidida_em: "2026-12-07T10:00:00Z",
        },
        {
          peca_id: "p4",
          cliente_id: "c2",
          decidida_em: "2026-11-30T10:00:00Z",
        },
        {
          peca_id: "p5",
          cliente_id: "c2",
          decidida_em: "2026-10-30T10:00:00Z",
        },
      ],
      "2026-12-13",
    );
    expect(r.total).toBe(3);
    expect(r.anterior).toBe(1);
    expect(r.porCliente[0]).toEqual({ clienteId: "c1", total: 2 });
  });

  it("início do mês, com deslocamento entre anos", () => {
    expect(inicioDoMes("2026-12-13")).toBe("2026-12-01");
    expect(inicioDoMes("2026-12-13", 1)).toBe("2027-01-01");
    expect(inicioDoMes("2026-01-20", -1)).toBe("2025-12-01");
  });
});
