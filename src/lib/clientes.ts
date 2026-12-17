export const LIMITE_LOCALIZACAO = 300;

export const STATUS_CLIENTE = {
  prospect: "Prospect",
  ativo: "Ativo",
  pausado: "Pausado",
  encerrado: "Encerrado",
} as const;
export type StatusCliente = keyof typeof STATUS_CLIENTE;

export const CATEGORIAS_ARQUIVO = {
  logo: "Logo",
  manual: "Manual de marca",
  fotos: "Fotos",
  outros: "Outros",
} as const;
export type CategoriaArquivo = keyof typeof CATEGORIAS_ARQUIVO;

export const PERMISSOES_CONTATO = [
  ["pode_solicitar", "Faz pedidos", true],
  ["pode_comentar", "Comenta", true],
  ["pode_aprovar", "Aprova peças", true],
  ["pode_ver_contrato", "Vê contrato e franquia", false],
  ["pode_ver_resultados", "Vê resultados", false],
] as const;

export const REDES = [
  ["instagram", "Instagram"],
  ["linkedin", "LinkedIn"],
  ["facebook", "Facebook"],
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
] as const;
