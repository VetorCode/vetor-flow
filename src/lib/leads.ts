export const ETAPAS_LEAD = [
  "prospeccao",
  "qualificacao",
  "reuniao",
  "proposta",
  "ganho",
  "perdido",
] as const;
export type EtapaLead = (typeof ETAPAS_LEAD)[number];

export const ROTULO_ETAPA_LEAD: Record<EtapaLead, string> = {
  prospeccao: "Prospecção",
  qualificacao: "Qualificação",
  reuniao: "Reunião de diagnóstico",
  proposta: "Proposta",
  ganho: "Ganho",
  perdido: "Perdido",
};

export const ORIGENS_LEAD = [
  "indicacao",
  "site",
  "instagram",
  "linkedin",
  "evento",
  "trafego",
  "prospeccao_ativa",
  "cliente",
  "outro",
] as const;
export type OrigemLead = (typeof ORIGENS_LEAD)[number];

export const ROTULO_ORIGEM_LEAD: Record<OrigemLead, string> = {
  indicacao: "Indicação",
  site: "Site",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  evento: "Evento ou feira",
  trafego: "Tráfego pago",
  prospeccao_ativa: "Prospecção ativa",
  cliente: "Cliente atual",
  outro: "Outro",
};

export const TIPOS_CONTATO = [
  "ligacao",
  "whatsapp",
  "email",
  "reuniao",
  "outro",
] as const;
export type TipoContato = (typeof TIPOS_CONTATO)[number];

export const ROTULO_TIPO_CONTATO: Record<TipoContato, string> = {
  ligacao: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  reuniao: "Reunião",
  outro: "Outro",
};

/** Próxima ação vencida: a data já passou (comparação de datas ISO, sem fuso). */
export function acaoVencida(data: string | null, hoje: string) {
  return !!data && data < hoje;
}
