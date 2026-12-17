import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";

export const podeConfigurarAssinatura = cache(async (clienteId: string) => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("pode_configurar_assinatura_email", {
    p_cliente: clienteId,
  });
  return data === true;
});
