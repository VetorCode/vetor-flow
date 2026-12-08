import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { seletor } from "@/lib/estilos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { criarPedido } from "../actions";
import { CamposPedido } from "../campos";

export const metadata: Metadata = { title: "Novo pedido" };

export default async function NovoPedidoPage({ searchParams }: PageProps<"/pedidos/novo">) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !temPermissao(ativo.cargo.permissoes, "pedidos.criar")) notFound();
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
      <Link href="/pedidos" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Pedidos
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">Novo pedido</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O pedido entra em triagem. Na próxima tela você escolhe o contrato e define as peças.
        </p>
      </header>

      {!clientes?.length ? (
        <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          Cadastre um cliente antes de criar o primeiro pedido.
        </p>
      ) : (
        <FormAcao acao={criarPedido} className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <div className="flex max-w-md flex-col gap-1.5">
            <label htmlFor="cliente" className="text-sm font-medium">
              Cliente
            </label>
            <select
              id="cliente"
              name="cliente_id"
              required
              defaultValue={typeof preSelecionado === "string" ? preSelecionado : ""}
              className={seletor}
            >
              <option value="" disabled>
                Escolha…
              </option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <CamposPedido prefixo="novo" />
          <div>
            <BotaoEnviar tamanho="default">Criar pedido</BotaoEnviar>
          </div>
        </FormAcao>
      )}
    </>
  );
}
