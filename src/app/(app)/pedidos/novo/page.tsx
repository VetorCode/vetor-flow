import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { FormularioNovoPedido } from "./formulario";

export const metadata: Metadata = { title: "Novo pedido" };

export default async function NovoPedidoPage({
  searchParams,
}: PageProps<"/pedidos/novo">) {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "pedidos.criar")
  )
    notFound();
  const { cliente: preSelecionado } = await searchParams;

  const supabase = await criarClienteServidor();
  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, nome, status")
    .eq("agencia_id", ativo.agencia.id)
    .is("excluido_em", null)
    .in("status", ["ativo", "prospect", "pausado"])
    .order("nome");

  return (
    <>
      <Link
        href="/pedidos"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Pedidos
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">Novo pedido</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O pedido vira uma tarefa de triagem para o atendimento do cliente.
          Anexe aqui links e arquivos de referência; na triagem se escolhe o
          contrato e as peças.
        </p>
      </header>

      {!clientes?.length ? (
        <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          Cadastre um cliente antes de criar o primeiro pedido.
        </p>
      ) : (
        <FormularioNovoPedido
          clientes={clientes.map((c) => ({ id: c.id, nome: c.nome }))}
          preSelecionado={
            typeof preSelecionado === "string" ? preSelecionado : ""
          }
        />
      )}
    </>
  );
}
