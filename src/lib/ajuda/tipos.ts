/** Conteúdo da Central de Ajuda: artigos (tutoriais) e perguntas frequentes. */

export type Publico = "equipe" | "cliente";

export type Bloco =
  | { t: "p"; texto: string }
  | { t: "titulo"; texto: string }
  | { t: "passos"; itens: string[] }
  | { t: "lista"; itens: string[] }
  | { t: "dica"; texto: string }
  | { t: "aviso"; texto: string };

export type Categoria = {
  id: string;
  titulo: string;
  descricao: string;
  publico: Publico;
};

export type Artigo = {
  slug: string;
  titulo: string;
  resumo: string;
  categoria: string;
  publico: Publico;
  /** Texto curto de quem consegue fazer isto (ex.: "Cargo com a permissão Criar pedidos"). */
  quem?: string;
  /** Tempo de leitura aproximado, em minutos. */
  minutos: number;
  blocos: Bloco[];
  /** Slugs de artigos relacionados. */
  veja?: string[];
};

export type Pergunta = {
  id: string;
  pergunta: string;
  resposta: string;
  categoria: string;
  publico: Publico;
  /** Slug do artigo que explica com mais detalhe. */
  artigo?: string;
};
