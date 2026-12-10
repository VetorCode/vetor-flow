import { redirect } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import MinhaSemana from "./minha-semana/page";

/**
 * Entrada do sistema. A equipe abre pelo Painel; "Minha semana" tem endereço próprio
 * (/minha-semana). O cliente continua vendo o próprio início, no portal.
 */
export default async function Inicio() {
  const { ativo } = await obterSessao();
  if (ativo?.cargo.tipo !== "cliente") redirect("/painel");
  return <MinhaSemana />;
}
