import { describe, expect, it } from "vitest";
import { agruparPecas, grupoDaPeca } from "./portal";

describe("portal do cliente", () => {
  it("separa o que espera aprovação, o que está em ajuste e o que já foi aprovado", () => {
    expect(grupoDaPeca("aprovacao_cliente")).toBe("aprovar");
    expect(grupoDaPeca("em_ajuste")).toBe("ajuste");
    for (const s of ["aprovada", "publicada", "concluida"]) expect(grupoDaPeca(s)).toBe("aprovadas");
    for (const s of ["em_producao", "revisao_interna", "cancelada"]) expect(grupoDaPeca(s)).toBeNull();
  });

  it("agrupa e descarta o que o cliente não vê", () => {
    const g = agruparPecas([
      { id: 1, status: "aprovacao_cliente" },
      { id: 2, status: "em_producao" },
      { id: 3, status: "publicada" },
      { id: 4, status: "aprovacao_cliente" },
    ]);
    expect(g.aprovar.map((p) => p.id)).toEqual([1, 4]);
    expect(g.ajuste).toEqual([]);
    expect(g.aprovadas.map((p) => p.id)).toEqual([3]);
  });
});
