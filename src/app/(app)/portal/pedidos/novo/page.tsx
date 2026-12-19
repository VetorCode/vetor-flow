import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { TipoDoFormato } from "@/lib/tipos-peca";
import { FormularioPedidoCliente } from "./formulario";

export const metadata: Metadata = { title: "Fazer um pedido" };

export default async function NovoPedidoDoClientePage() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();

  // empresas em que a pessoa pode pedir (em geral, uma só)
  const supabase = await criarClienteServidor();
  const { data: acessos } = await supabase
    .from("acessos_cliente")
    .select("cliente_id")
    .eq("pode_solicitar", true)
    .is("excluido_em", null);
  const ids = (acessos ?? []).map((a) => a.cliente_id as string);
  const { data: clientes } = ids.length
    ? await supabase
        .from("clientes")
        .select("id, nome")
        .in("id", ids)
        .is("excluido_em", null)
        .order("nome")
    : { data: [] as { id: string; nome: string }[] };
  if (!clientes?.length) notFound();
  // a empresa aberta no portal vem escolhida
  const { ativa } = await empresaAtiva();
  const ordenados = [...clientes].sort(
    (a, b) => Number(b.id === ativa?.id) - Number(a.id === ativa?.id),
  );

  // o que o contrato ativo de cada empresa cobre (Social Media, Design, Vídeo)
  const tiposPorCliente: Record<string, TipoDoFormato[]> = {};
  await Promise.all(
    ordenados.map(async (c) => {
      const { data } = await supabase.rpc("tipos_do_contrato", {
        p_cliente: c.id,
      });
      tiposPorCliente[c.id] = ((data ?? []) as string[]).filter(
        (t): t is TipoDoFormato =>
          t === "social" || t === "design" || t === "video",
      );
    }),
  );

  return (
    <>
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Início
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">
          Fazer um pedido
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Conte o que você precisa. O atendimento da agência recebe, analisa e
          responde com o andamento.
        </p>
      </header>
      <FormularioPedidoCliente
        clientes={ordenados as { id: string; nome: string }[]}
        tiposPorCliente={tiposPorCliente}
      />
    </>
  );
}
