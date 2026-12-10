import {
  BadgeCheck,
  Clapperboard,
  Compass,
  Globe,
  Layers,
  Magnet,
  Megaphone,
  Palette,
  Smartphone,
  Video,
  type LucideIcon,
} from "lucide-react";

/** Ícones disponíveis para um tipo de serviço (o banco guarda só a chave). */
export const ICONES_SERVICO: Record<string, LucideIcon> = {
  palette: Palette,
  clapperboard: Clapperboard,
  smartphone: Smartphone,
  megaphone: Megaphone,
  compass: Compass,
  magnet: Magnet,
  video: Video,
  globe: Globe,
  "badge-check": BadgeCheck,
  layers: Layers,
};

/** Nome de cada ícone na lista de escolha, em português. */
export const ROTULOS_ICONE: Record<string, string> = {
  palette: "Paleta (design)",
  clapperboard: "Claquete (motion)",
  smartphone: "Celular (redes sociais)",
  megaphone: "Megafone (anúncios)",
  compass: "Bússola (estratégia)",
  magnet: "Ímã (inbound)",
  video: "Câmera (audiovisual)",
  globe: "Globo (site)",
  "badge-check": "Selo (branding)",
  layers: "Camadas (outros)",
};

export const COR_PADRAO = "#0e7c74";

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Ícone e cor do serviço: o que está cadastrado, ou um palpite pelo nome. */
export function aparenciaDoServico(
  nome: string,
  icone?: string | null,
  cor?: string | null,
) {
  const palpite = ICONES_POR_NOME.find(([re]) => re.test(semAcento(nome)));
  const chave =
    icone && icone in ICONES_SERVICO ? icone : (palpite?.[1] ?? "layers");
  return {
    Icone: ICONES_SERVICO[chave],
    cor:
      cor && /^#[0-9a-f]{6}$/i.test(cor) ? cor : (palpite?.[2] ?? COR_PADRAO),
  };
}

const ICONES_POR_NOME: [RegExp, string, string][] = [
  [/social|marketing digital/, "smartphone", "#ec4899"],
  [/trafego|anuncio|midia paga/, "megaphone", "#2563eb"],
  [/motion|animac/, "clapperboard", "#f97316"],
  [/audiovisual|video|filme/, "video", "#dc2626"],
  [/estrateg/, "compass", "#0e7c74"],
  [/inbound|conteudo/, "magnet", "#16a34a"],
  [/site|web|landing/, "globe", "#0891b2"],
  [/branding|marca/, "badge-check", "#7c3aed"],
  [/design/, "palette", "#a855f7"],
];

/** Quais filtros fazem sentido para cada tipo de serviço (além dos que valem para todos). */
export type PerfilDeFiltros = {
  /** atalhos "Este mês" e "Próximo mês" da publicação */
  mesesRapidos: boolean;
  /** filtro por semestre de publicação */
  semestre: boolean;
  /** filtro por tema do planejamento editorial */
  tema: boolean;
  /** filtro por plataforma (Instagram, LinkedIn, Meta Ads...) */
  plataforma: boolean;
  /** filtro por bimestre de publicação */
  bimestre: boolean;
  /** visão com que a tela abre quando a pessoa não escolheu uma */
  vistaPadrao: "tabela" | "kanban" | "calendario";
  /** texto de apoio sob o título */
  dica: string;
};

const GERAL: PerfilDeFiltros = {
  mesesRapidos: false,
  semestre: false,
  tema: false,
  plataforma: false,
  bimestre: false,
  vistaPadrao: "tabela",
  dica: "As peças dos seus clientes, etapa por etapa.",
};

export function perfilDeFiltros(nomeDoServico: string | null): PerfilDeFiltros {
  if (!nomeDoServico) return GERAL;
  const n = semAcento(nomeDoServico);
  if (/social|marketing digital/.test(n))
    return {
      mesesRapidos: true,
      semestre: true,
      bimestre: true,
      tema: true,
      plataforma: true,
      vistaPadrao: "calendario",
      dica: "Calendário editorial do mês, por tema e por plataforma.",
    };
  if (/inbound|trafego|anuncio|midia paga/.test(n))
    return {
      mesesRapidos: true,
      semestre: true,
      bimestre: true,
      tema: true,
      plataforma: true,
      vistaPadrao: "calendario",
      dica: "Conteúdos, páginas e anúncios por tema, plataforma e mês.",
    };
  if (/estrateg/.test(n))
    return {
      ...GERAL,
      semestre: true,
      bimestre: true,
      tema: true,
      dica: "Pesquisas, estratégias e campanhas por semestre e tema.",
    };
  if (/audiovisual|video|filme|motion|animac/.test(n))
    return {
      ...GERAL,
      mesesRapidos: true,
      vistaPadrao: "calendario",
      dica: "Roteiro, captação e edição, com as entregas do mês.",
    };
  if (/branding|marca|design/.test(n))
    return {
      ...GERAL,
      mesesRapidos: true,
      dica: "Peças e entregas de marca por mês.",
    };
  return { ...GERAL, mesesRapidos: true };
}

/** O que o menu e as telas precisam de um tipo de serviço. */
export type ServicoMenu = {
  id: string;
  nome: string;
  icone: string | null;
  cor: string | null;
};
