import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { criarClienteServidor } from "@/lib/supabase/server";

export const COOKIE_CLIENTE_FOCO = "vf_cliente_foco";

export type ClienteDaCarteira = { id: string; nome: string };

/** Clientes que a pessoa da equipe enxerga (a carteira dela; o RLS decide quais são). */
export const carteiraDaEquipe = cache(
  async (): Promise<ClienteDaCarteira[]> => {
    const supabase = await criarClienteServidor();
    const { data } = await supabase
      .from("clientes")
      .select("id, nome")
      .is("excluido_em", null)
      .order("nome");
    return (data ?? []) as ClienteDaCarteira[];
  },
);

/**
 * Cliente em foco no menu lateral da equipe: quando escolhido, as telas mostram só o que é dele.
 * Sem escolha (o padrão), vale a carteira inteira. O cookie só vale se o cliente ainda for da carteira.
 */
export const clienteEmFoco = cache(async (): Promise<string | null> => {
  const id = (await cookies()).get(COOKIE_CLIENTE_FOCO)?.value;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const carteira = await carteiraDaEquipe();
  return carteira.some((c) => c.id === id) ? id : null;
});
