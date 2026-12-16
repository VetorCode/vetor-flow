import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { dataBr } from "@/lib/contratos";
import {
  COR_ESTADO_PEDIDO,
  ROTULO_FASE,
  faseDoCliente,
  textoPrazoCliente,
  type EstadoPedido,
} from "@/lib/pedidos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { FormularioEditarPedido } from "./formulario";

export const metadata: Metadata = { title: "Pedido" };

export default function PedidoDoClientePage({
  params,
}: PageProps<"/portal/pedidos/[id]">) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const supabase = await criarClienteServidor();
  const { data: p } = await supabase
    .from("pedidos")
    .select(
      "id, numero, titulo, briefing, objetivo, estado, origem, criado_por, criado_em, prazo_prometido, prazo_sugerido, prazo_situacao, prazo_justificativa",
    )
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!p) notFound();
  const { data: pecas } = await supabase
    .from("pecas")
    .select("status")
    .eq("pedido_id", id)
    .is("excluido_em", null);
  const fase = faseDoCliente(
    p.estado as EstadoPedido,
    (pecas ?? []).map((x) => String(x.status)),
  );
  const prazoTexto = textoPrazoCliente(
    {
      prazo_prometido: p.prazo_prometido as string | null,
      prazo_sugerido: p.prazo_sugerido as string | null,
      prazo_situacao: p.prazo_situacao as string | null,
      prazo_justificativa: p.prazo_justificativa as string | null,
    },
    dataBr,
  );
  const editavel =
    p.estado === "triagem" &&
    p.origem === "portal" &&
    p.criado_por === pessoa.id;
  const prazoEditavel =
    p.prazo_situacao === null || p.prazo_situacao === "aguardando";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <Link
        href="/portal/pedidos"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Pedidos
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            #{p.numero} {p.titulo}
          </h1>
          <p className="text-sm text-muted-foreground">
            Pedido em {dataBr(String(p.criado_em).slice(0, 10))}
            {prazoTexto && ` · ${prazoTexto}`}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-medium",
            COR_ESTADO_PEDIDO[p.estado as EstadoPedido],
          )}
        >
          {ROTULO_FASE[fase]}
        </span>
      </header>
      {editavel ? (
        <FormularioEditarPedido
          pedido={{
            id: p.id as string,
            titulo: p.titulo as string,
            briefing: p.briefing as string,
            objetivo: (p.objetivo as string | null) ?? "",
            prazo: (p.prazo_sugerido as string | null) ?? "",
          }}
          prazoEditavel={prazoEditavel}
        />
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-6 text-sm">
          <div>
            <div className="text-xs font-medium text-muted-foreground">
              O que você pediu
            </div>
            <p className="mt-1 whitespace-pre-wrap">{p.briefing}</p>
          </div>
          {p.objetivo && (
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Objetivo
              </div>
              <p className="mt-1 whitespace-pre-wrap">{p.objetivo}</p>
            </div>
          )}
          {p.estado !== "triagem" && (
            <p className="text-xs text-muted-foreground">
              O pedido já está em andamento e não pode mais ser editado aqui.
              Para mudar algo, fale com o atendimento.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
