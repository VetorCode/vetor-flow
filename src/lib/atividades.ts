export type Atividade = {
  id: string;
  ator_id: string | null;
  acao: "criar" | "alterar" | "excluir" | "restaurar" | "remover";
  tabela: string;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criado_em: string;
};

const NOMES_CAMPO: Record<string, string> = {
  nome: "nome",
  codigo: "código",
  segmento: "segmento",
  status: "situação",
  responsavel_id: "atendimento responsável",
  site: "site",
  redes: "redes",
  rodadas_ajuste: "rodadas de ajuste",
  cobra_rodada_extra: "cobrança de rodada extra",
  email: "e-mail",
  telefone: "telefone",
  cargo: "cargo",
  briefing: "briefing",
  tom_de_voz: "tom de voz",
  missao: "missão",
  visao: "visão",
  valores: "valores",
  padroes_visuais: "padrões visuais",
  cores: "cores",
  fontes: "fontes",
  categoria: "categoria",
  pode_solicitar: "fazer pedidos",
  pode_comentar: "comentar",
  pode_aprovar: "aprovar",
  pode_ver_contrato: "ver contrato",
  pode_ver_resultados: "ver resultados",
};

const IGNORAR = new Set(["atualizado_em", "criado_em", "criado_por", "id", "agencia_id", "cliente_id"]);

/** Campos que mudaram entre antes e depois (nomes em português). */
export function camposAlterados(antes: Record<string, unknown> | null, depois: Record<string, unknown> | null) {
  if (!antes || !depois) return [];
  return Object.keys(depois)
    .filter((k) => !IGNORAR.has(k) && JSON.stringify(antes[k]) !== JSON.stringify(depois[k]))
    .map((k) => NOMES_CAMPO[k] ?? k);
}

const OBJETO: Record<string, (d: Record<string, unknown>) => string> = {
  clientes: (d) => `o cliente ${d.nome ?? ""}`.trim(),
  contatos: (d) => `o contato ${d.nome ?? ""}`.trim(),
  cliente_marca: () => "a marca",
  arquivos_cliente: (d) => `o arquivo ${d.nome ?? ""}`.trim(),
  acessos_cliente: () => "um acesso ao portal",
  convites: (d) => `o convite para ${d.email ?? ""}`.trim(),
};

/** Frase curta para o histórico: "alterou o contato Paula (e-mail, telefone)". */
export function descreverAtividade(a: Pick<Atividade, "acao" | "tabela" | "antes" | "depois">) {
  const dados = (a.depois ?? a.antes ?? {}) as Record<string, unknown>;
  const objeto = (OBJETO[a.tabela] ?? (() => `um registro de ${a.tabela}`))(dados);
  switch (a.acao) {
    case "criar":
      return `criou ${objeto}`;
    case "excluir":
      return `removeu ${objeto}`;
    case "restaurar":
      return `restaurou ${objeto}`;
    case "remover":
      return `apagou ${objeto}`;
    default: {
      const campos = camposAlterados(a.antes, a.depois);
      return campos.length ? `alterou ${objeto} (${campos.join(", ")})` : `alterou ${objeto}`;
    }
  }
}
