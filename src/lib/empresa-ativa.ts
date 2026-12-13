import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { criarClienteServidor } from "@/lib/supabase/server";

export const COOKIE_EMPRESA = "vf_empresa";

export type Empresa = { id: string; nome: string };

/**
 * Empresas (clientes) a que o contato de cliente tem acesso na agência ativa. Quem decide o que ele
 * enxerga é o RLS; aqui só se escolhe qual delas está "aberta" no portal, guardada num cookie.
 * Com uma empresa só, ela é sempre a ativa e nada muda para a pessoa.
 */
export const empresasDoCliente = cache(async (): Promise<Empresa[]> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("clientes")
    .select("id, nome")
    .is("excluido_em", null)
    .order("nome");
  return (data ?? []) as Empresa[];
});

export async function empresaAtiva(): Promise<{
  empresas: Empresa[];
  ativa: Empresa | null;
}> {
  const empresas = await empresasDoCliente();
  const escolhida = (await cookies()).get(COOKIE_EMPRESA)?.value;
  const ativa = empresas.find((e) => e.id === escolhida) ?? empresas[0] ?? null;
  return { empresas, ativa };
}
