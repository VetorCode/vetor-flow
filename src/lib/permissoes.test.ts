import { describe, expect, it } from "vitest";
import { PERMISSOES, ROTULOS_PERMISSAO, ehPermissao, temPermissao } from "./permissoes";

describe("permissões", () => {
  it("tem as 14 chaves da especificação, sem repetição", () => {
    expect(PERMISSOES).toHaveLength(14);
    expect(new Set(PERMISSOES).size).toBe(PERMISSOES.length);
  });

  it("tem rótulo em português para cada chave", () => {
    for (const p of PERMISSOES) expect(ROTULOS_PERMISSAO[p]).toBeTruthy();
  });

  it("reconhece chaves válidas e recusa as inventadas", () => {
    expect(ehPermissao("clientes.editar")).toBe(true);
    expect(ehPermissao("clientes.apagar")).toBe(false);
  });

  it("temPermissao lida com lista vazia ou ausente", () => {
    expect(temPermissao(["contratos.ver"], "contratos.ver")).toBe(true);
    expect(temPermissao([], "contratos.ver")).toBe(false);
    expect(temPermissao(null, "contratos.ver")).toBe(false);
  });
});
