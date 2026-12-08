type ErroBanco = { code?: string; message?: string } | null | undefined;

/**
 * Mensagem em português para erros vindos do banco (PostgREST/Postgres).
 * As exceções das nossas funções já vêm em português e são repassadas.
 */
export function traduzirErroBanco(erro: ErroBanco): string {
  if (!erro) return "Não deu certo. Tente de novo.";
  const msg = erro.message ?? "";
  if (/row-level security|permission denied/i.test(msg)) {
    return "Você não tem permissão para fazer isso.";
  }
  switch (erro.code) {
    case "23505":
      return "Já existe um item com esse nome.";
    case "23503":
      return "Um item ligado a este não foi encontrado (ou é de outra agência).";
    case "23514":
    case "42501":
    case "P0001":
    case "P0002":
    case "22023":
      // exceções nossas (raise exception ... ) em português
      return /check constraint/i.test(msg)
        ? "Algum valor está fora do permitido."
        : msg;
    default:
      return "Não deu certo. Tente de novo.";
  }
}

export type EstadoAcao = {
  erro?: string;
  ok?: string;
  link?: string;
  id?: string;
};
