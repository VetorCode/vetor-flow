import { ARTIGOS_CLIENTES } from "./artigos-clientes";
import { ARTIGOS_GESTAO } from "./artigos-gestao";
import { ARTIGOS_INICIO } from "./artigos-inicio";
import { ARTIGOS_PEDIDOS } from "./artigos-pedidos";
import { ARTIGOS_PORTAL } from "./artigos-portal";
import { FAQ } from "./faq";
import { type ItemBusca } from "./busca";
import type { Artigo, Categoria, Pergunta, Publico } from "./tipos";

export type { Artigo, Bloco, Categoria, Pergunta, Publico } from "./tipos";
export { buscar, normalizar, type ItemBusca } from "./busca";

export const CATEGORIAS: Categoria[] = [
  {
    id: "comecando",
    titulo: "Começando",
    descricao: "Primeiro acesso, menu, Minha semana e sua conta.",
    publico: "equipe",
  },
  {
    id: "clientes",
    titulo: "Clientes",
    descricao: "Ficha, marcas, avisos, planejamento e acesso ao portal.",
    publico: "equipe",
  },
  {
    id: "contratos",
    titulo: "Contratos",
    descricao: "Franquia, itens, excedente e contratos de projeto.",
    publico: "equipe",
  },
  {
    id: "pedidos",
    titulo: "Pedidos e peças",
    descricao: "Criar, triar, produzir, enviar versão e aprovar.",
    publico: "equipe",
  },
  {
    id: "producao",
    titulo: "Produção e Painel",
    descricao: "Calendário, tabela, filtros e indicadores da agência.",
    publico: "equipe",
  },
  {
    id: "configuracoes",
    titulo: "Configurações",
    descricao: "Membros, cargos, serviços, formatos e alertas.",
    publico: "equipe",
  },
  {
    id: "portal",
    titulo: "Portal do cliente",
    descricao: "Aprovar peças, pedir ajustes e fazer pedidos.",
    publico: "cliente",
  },
];

export const ARTIGOS: Artigo[] = [
  ...ARTIGOS_INICIO,
  ...ARTIGOS_CLIENTES,
  ...ARTIGOS_PEDIDOS,
  ...ARTIGOS_GESTAO,
  ...ARTIGOS_PORTAL,
];

export const PERGUNTAS: Pergunta[] = FAQ;

export function publicoDoCargo(tipo: string | null | undefined): Publico {
  return tipo === "equipe" ? "equipe" : "cliente";
}

/**
 * A equipe lê tudo (inclusive o que o cliente vê, para orientar quem usa o portal).
 * O cliente lê só o que é dele.
 */
function visivel(para: Publico, doConteudo: Publico) {
  return para === "equipe" || doConteudo === "cliente";
}

export function categoriasDo(publico: Publico) {
  return CATEGORIAS.filter((c) => visivel(publico, c.publico));
}

export function artigosDo(publico: Publico) {
  return ARTIGOS.filter((a) => visivel(publico, a.publico));
}

export function perguntasDo(publico: Publico) {
  return PERGUNTAS.filter((p) => visivel(publico, p.publico));
}

export function obterArtigo(slug: string) {
  return ARTIGOS.find((a) => a.slug === slug);
}

/** Texto corrido do artigo, para a busca. */
export function textoDoArtigo(a: Artigo) {
  return a.blocos
    .map((b) =>
      b.t === "passos" || b.t === "lista" ? b.itens.join(" ") : b.texto,
    )
    .join(" ");
}

export function indiceDeBusca(publico: Publico): ItemBusca[] {
  return [
    ...artigosDo(publico).map<ItemBusca>((a) => ({
      tipo: "artigo",
      titulo: a.titulo,
      resumo: a.resumo,
      href: `/ajuda/${a.slug}`,
      texto: textoDoArtigo(a),
      categoria: a.categoria,
    })),
    ...perguntasDo(publico).map<ItemBusca>((p) => ({
      tipo: "pergunta",
      titulo: p.pergunta,
      resumo: p.resposta,
      href: p.artigo ? `/ajuda/${p.artigo}` : `/ajuda/faq#${p.id}`,
      texto: p.resposta,
      categoria: p.categoria,
    })),
  ];
}
