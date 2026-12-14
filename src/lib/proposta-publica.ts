import "server-only";
import type { DadosApresentacao } from "@/components/apresentacao-proposta";
import { clienteAnonimo } from "@/lib/link-aprovacao";

const FORMATO_SLUG = /^[a-z0-9-]{8,80}$/;

export type PropostaPublica = DadosApresentacao & {
  agencia_id: string;
  status: string;
};

/** Lê a proposta pelo link, sem login. O banco só devolve o que não é rascunho nem excluído. */
export async function lerPropostaPublica(
  slug: string,
): Promise<PropostaPublica | null> {
  if (!FORMATO_SLUG.test(slug)) return null;
  const { data, error } = await clienteAnonimo().rpc("proposta_publica", {
    p_slug: slug,
  });
  if (error || !data) return null;
  return data as PropostaPublica;
}
