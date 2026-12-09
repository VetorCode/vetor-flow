import { temPermissao, type Permissao } from "@/lib/permissoes";

export const PERFIS = ["gestor", "atendimento", "equipe"] as const;
export type Perfil = (typeof PERFIS)[number];

export const ROTULO_PERFIL: Record<Perfil, string> = {
  gestor: "Gestão",
  atendimento: "Atendimento",
  equipe: "Equipe de produção",
};

export type ChaveBloco =
  "atencao" | "diagnostico" | "carga" | "fluxo" | "devolucoes" | "datas";

export const BLOCOS: {
  chave: ChaveBloco;
  rotulo: string;
  descricao: string;
  perfis: readonly Perfil[];
}[] = [
  {
    chave: "atencao",
    rotulo: "Atenção agora",
    descricao:
      "Alertas de atraso, refação e espera, do mais grave ao mais leve.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "diagnostico",
    rotulo: "Saúde das parcerias",
    descricao:
      "Risco de ruído por cliente e o que fazer para proteger a parceria.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "carga",
    rotulo: "Carga da equipe",
    descricao: "Tarefas em aberto e atrasadas por pessoa.",
    perfis: ["gestor"],
  },
  {
    chave: "fluxo",
    rotulo: "Peças por etapa",
    descricao: "Quantas peças estão em cada etapa agora.",
    perfis: ["gestor", "atendimento", "equipe"],
  },
  {
    chave: "devolucoes",
    rotulo: "Refações e devoluções",
    descricao: "Rodadas de ajuste dos últimos 30 dias, por cliente.",
    perfis: ["gestor", "atendimento"],
  },
  {
    chave: "datas",
    rotulo: "Próximas datas",
    descricao: "Datas comemorativas dos clientes nos próximos 30 dias.",
    perfis: ["gestor", "atendimento", "equipe"],
  },
];

export type Blocos = Partial<
  Record<Perfil, Partial<Record<ChaveBloco, boolean>>>
>;

/** Quem tem poder de gestão vê o painel da gestão; quem tria vê o do atendimento; o resto, o da equipe. */
export function perfilDasPermissoes(
  permissoes: readonly Permissao[] | null | undefined,
): Perfil {
  if (
    temPermissao(permissoes, "configuracoes.editar") ||
    temPermissao(permissoes, "relatorios.ver") ||
    temPermissao(permissoes, "clientes.ver_todos")
  )
    return "gestor";
  if (temPermissao(permissoes, "pedidos.triar")) return "atendimento";
  return "equipe";
}

/** Bloco ligado: o que não foi desligado na configuração fica ligado. */
export function blocoLigado(
  blocos: Blocos | null | undefined,
  perfil: Perfil,
  chave: ChaveBloco,
): boolean {
  const def = BLOCOS.find((b) => b.chave === chave);
  if (!def?.perfis.includes(perfil)) return false;
  return blocos?.[perfil]?.[chave] !== false;
}

/** Aceita só perfis e blocos conhecidos, com valor verdadeiro ou falso. */
export function normalizarBlocos(entrada: unknown): Blocos {
  const saida: Blocos = {};
  if (!entrada || typeof entrada !== "object") return saida;
  for (const p of PERFIS) {
    const bruto = (entrada as Record<string, unknown>)[p];
    if (!bruto || typeof bruto !== "object") continue;
    for (const b of BLOCOS) {
      const v = (bruto as Record<string, unknown>)[b.chave];
      if (typeof v === "boolean") (saida[p] ??= {})[b.chave] = v;
    }
  }
  return saida;
}

export type Sinal = {
  cliente_id: string;
  cliente: string;
  codigo: string;
  gravidade: 1 | 2 | 3;
  quantidade: number;
  detalhe: string;
};

export const ROTULO_SINAL: Record<string, string> = {
  refacao: "Refações",
  atraso: "Tarefas atrasadas",
  pedido_atrasado: "Prazo prometido vencido",
  triagem_parada: "Triagem parada",
  cliente_sem_resposta: "Esperando o cliente",
};

export const O_QUE_FAZER: Record<string, string> = {
  refacao:
    "Marque um alinhamento com o cliente: revise o briefing e combine o que será aprovado antes de refazer.",
  atraso:
    "Reveja os prazos com a equipe e avise o cliente antes que ele pergunte.",
  pedido_atrasado:
    "Comunique o novo prazo ao cliente hoje e registre o motivo do atraso.",
  triagem_parada:
    "Faça a triagem hoje ou passe para outra pessoa; pedido parado vira reclamação.",
  cliente_sem_resposta:
    "Cobre o retorno por telefone ou WhatsApp e explique o efeito no prazo.",
};

export type NivelRisco = "alto" | "medio" | "atencao";

export const ROTULO_RISCO: Record<NivelRisco, string> = {
  alto: "Risco alto de ruído",
  medio: "Risco médio",
  atencao: "Fique de olho",
};

export type ResumoCliente = {
  clienteId: string;
  cliente: string;
  nivel: NivelRisco;
  pontos: number;
  sinais: Sinal[];
};

/** Agrupa os sinais por cliente e dá o nível de risco: soma das gravidades (6+ alto, 3+ médio). */
export function resumirPorCliente(sinais: Sinal[]): ResumoCliente[] {
  const por = new Map<string, Sinal[]>();
  for (const s of sinais)
    por.set(s.cliente_id, [...(por.get(s.cliente_id) ?? []), s]);
  return [...por.entries()]
    .map(([clienteId, lista]) => {
      const pontos = lista.reduce((n, s) => n + s.gravidade, 0);
      const nivel: NivelRisco =
        pontos >= 6 ? "alto" : pontos >= 3 ? "medio" : "atencao";
      return {
        clienteId,
        cliente: lista[0].cliente,
        nivel,
        pontos,
        sinais: [...lista].sort((a, b) => b.gravidade - a.gravidade),
      };
    })
    .sort(
      (a, b) =>
        b.pontos - a.pontos || a.cliente.localeCompare(b.cliente, "pt-BR"),
    );
}
