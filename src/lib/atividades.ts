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
  titulo: "título",
  vigencia_inicio: "início da vigência",
  vigencia_fim: "fim da vigência",
  modelo_cobranca: "cobrança",
  valor_mensal: "valor mensal",
  valor_por_km: "valor por km",
  emergencia_cobrada: "emergência cobrada",
  valor_emergencia: "valor da emergência",
  sla: "SLA",
  reajuste: "reajuste",
  franquia_acumulativa: "franquia acumulativa",
  quantidade: "quantidade",
  periodicidade: "periodicidade",
  dia: "dia",
  mes: "mês",
  ano: "ano",
  antecedencia_dias: "antecedência do lembrete",
  alerta_percentual: "alerta",
  regra_excedente: "regra de excedente",
  valor_unitario: "valor unitário",
  prioridade: "prioridade",
  complexidade: "complexidade",
  mes_referencia: "mês de referência",
  prazo_prometido: "prazo prometido",
  estado: "estado",
  contrato_id: "contrato",
  plataforma: "plataforma",
  data_publicacao: "data de publicação",
  pessoa_id: "responsável",
  prazo: "prazo",
  excedente: "excedente",
  motivo_devolucao: "motivo da devolução",
  devolucoes: "devoluções",
  comentario_decisao: "comentário da decisão",
  observacao: "observação",
  objetivo: "objetivo",
  publico: "público",
  mensagem_principal: "mensagem principal",
  headline: "headline",
  texto_card: "texto do card",
  chamada_acao: "chamada para ação",
  referencias: "referências",
  observacoes: "observações",
  conteudo: "conteúdo",
  entrega: "entrega",
  url: "link",
  resolvida_em: "resolvido",
  prazo_triagem: "prazo da triagem",
  triagem_responsavel_id: "responsável pela triagem",
};

const IGNORAR = new Set([
  "atualizado_em",
  "criado_em",
  "criado_por",
  "id",
  "agencia_id",
  "cliente_id",
]);

/** Campos que mudaram entre antes e depois (nomes em português). */
export function camposAlterados(
  antes: Record<string, unknown> | null,
  depois: Record<string, unknown> | null,
) {
  if (!antes || !depois) return [];
  return Object.keys(depois)
    .filter(
      (k) =>
        !IGNORAR.has(k) &&
        JSON.stringify(antes[k]) !== JSON.stringify(depois[k]),
    )
    .map((k) => NOMES_CAMPO[k] ?? k);
}

const OBJETO: Record<string, (d: Record<string, unknown>) => string> = {
  clientes: (d) => `o cliente ${d.nome ?? ""}`.trim(),
  contatos: (d) => `o contato ${d.nome ?? ""}`.trim(),
  datas_comemorativas: (d) => `a data ${d.titulo ?? ""}`.trim(),
  cliente_marca: () => "a marca",
  arquivos_cliente: (d) => `o arquivo ${d.nome ?? ""}`.trim(),
  acessos_cliente: () => "um acesso ao portal",
  assinaturas_email: () => "a assinatura de e-mail",
  assinaturas_publicadas: () => "uma assinatura de e-mail publicada",
  contratos: (d) => `o contrato ${d.titulo ?? ""}`.trim(),
  contrato_itens: () => "um item da franquia",
  consumos: (d) => `uma autorização de excedente (${d.quantidade ?? 1})`,
  pedidos: (d) => `o pedido #${d.numero ?? ""} ${d.titulo ?? ""}`.trim(),
  pecas: (d) => `a peça ${d.titulo ?? ""}`.trim(),
  tarefas: (d) => `a tarefa ${d.titulo ?? ""}`.trim(),
  cliente_equipe: () => "a equipe do cliente",
  peca_briefings: () => "o briefing da peça",
  referencias: (d) => `a referência ${d.titulo ?? ""}`.trim(),
  anotacoes: () => "um comentário na arte",
  comentarios: () => "um comentário da peça",
  versoes: (d) => `a versão V${d.numero ?? ""} (${d.nome ?? "arquivo"})`,
  convites: (d) => `o convite para ${d.email ?? ""}`.trim(),
};

/** Frase curta para o histórico: "alterou o contato Paula (e-mail, telefone)". */
export function descreverAtividade(
  a: Pick<Atividade, "acao" | "tabela" | "antes" | "depois">,
) {
  const dados = (a.depois ?? a.antes ?? {}) as Record<string, unknown>;
  const objeto = (OBJETO[a.tabela] ?? (() => `um registro de ${a.tabela}`))(
    dados,
  );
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
      return campos.length
        ? `alterou ${objeto} (${campos.join(", ")})`
        : `alterou ${objeto}`;
    }
  }
}
