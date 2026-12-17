import "server-only";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";

export const acessoAssinatura = cache(async (clienteId: string) => {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("pode_configurar_assinatura_email", {
    p_cliente: clienteId,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") return "somente-previa";
  return data === true ? "editar" : "negado";
});
