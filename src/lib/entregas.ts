/** O que cada etapa de trabalho entrega antes de poder ser concluída. */
export type Entrega = "nenhuma" | "briefing" | "conteudo" | "arquivo";

export const ROTULO_ENTREGA: Record<Entrega, string> = {
  nenhuma: "Nenhuma (só marcar como feita)",
  briefing: "Briefing preenchido",
  conteudo: "Conteúdo escrito",
  arquivo: "Arquivo enviado",
};

export const CAMPOS_BRIEFING = [
  {
    chave: "objetivo",
    rotulo: "Objetivo",
    ajuda: "O que esta peça precisa conseguir.",
    obrigatorio: true,
  },
  {
    chave: "mensagem_principal",
    rotulo: "Mensagem principal",
    ajuda: "A ideia central que o público precisa levar.",
    obrigatorio: true,
  },
  {
    chave: "headline",
    rotulo: "Headline",
    ajuda: "O título que vai na arte.",
    obrigatorio: false,
  },
  {
    chave: "texto_card",
    rotulo: "Texto do card",
    ajuda: "O texto que vai na arte, abaixo da headline.",
    obrigatorio: false,
  },
  {
    chave: "chamada_acao",
    rotulo: "Chamada para ação (se houver)",
    ajuda: "O que a pessoa deve fazer depois de ver. Não é obrigatória.",
    obrigatorio: false,
  },
  {
    chave: "publico",
    rotulo: "Público",
    ajuda: "Para quem a peça fala.",
    obrigatorio: false,
  },
  {
    chave: "referencias",
    rotulo: "Referências",
    ajuda: "Links, exemplos, o que gostar ou evitar.",
    obrigatorio: false,
  },
  {
    chave: "observacoes",
    rotulo: "Observações do cliente",
    ajuda: "O que foi combinado e não pode faltar.",
    obrigatorio: false,
  },
] as const;

export type CampoBriefing = (typeof CAMPOS_BRIEFING)[number]["chave"];
export type BriefingPeca = Partial<
  Record<CampoBriefing | "conteudo", string | null>
>;

const preenchido = (v: string | null | undefined) =>
  (v ?? "").trim().length >= 3;

/** O que falta para a etapa poder ser concluída (null = pode). O banco confere de novo ao concluir. */
export function faltaEntregar(
  entrega: Entrega,
  briefing: BriefingPeca | null,
  temArquivoDaEtapa: boolean,
): string | null {
  if (
    entrega === "briefing" &&
    !(
      preenchido(briefing?.objetivo) && preenchido(briefing?.mensagem_principal)
    )
  ) {
    return "Preencha o objetivo e a mensagem principal do briefing.";
  }
  if (entrega === "conteudo" && !preenchido(briefing?.conteudo))
    return "Escreva o conteúdo da peça.";
  if (entrega === "arquivo" && !temArquivoDaEtapa)
    return "Envie a versão da peça (o arquivo) desta etapa.";
  return null;
}
