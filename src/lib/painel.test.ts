import { describe, expect, it } from "vitest";
import {
  blocoLigado,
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
});
