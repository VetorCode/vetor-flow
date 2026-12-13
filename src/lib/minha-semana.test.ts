import { describe, expect, it } from "vitest";
import { agruparSemana, grupoDaTarefa } from "./minha-semana";

const t = (situacao: string, motivo: string | null = null) => ({
  situacao,
  motivo_devolucao: motivo,
});

describe("minha semana", () => {
  it("alteração do cliente vai para o topo, mesmo atrasada", () => {
    expect(
      grupoDaTarefa(t("atrasada", "Ajuste pedido pelo cliente: trocar a foto")),
    ).toBe("cliente");
  });
  it("devolução interna não conta como do cliente", () => {
    expect(grupoDaTarefa(t("hoje", "Faltou o logo"))).toBe("hoje");
  });
  it("sem prazo e próximas ficam no prazo", () => {
    expect(grupoDaTarefa(t("sem_prazo"))).toBe("no_prazo");
    expect(grupoDaTarefa(t("proxima"))).toBe("no_prazo");
  });
  it("agrupa cada tarefa uma única vez", () => {
    const g = agruparSemana([
      t("atrasada"),
      t("hoje"),
      t("proxima"),
      t("hoje", "Ajuste pedido pelo cliente: x"),
    ]);
    expect(g.cliente).toHaveLength(1);
    expect(g.atrasadas).toHaveLength(1);
    expect(g.hoje).toHaveLength(1);
    expect(g.no_prazo).toHaveLength(1);
  });
});
