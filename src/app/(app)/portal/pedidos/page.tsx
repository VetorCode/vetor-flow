import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { dataBr } from "@/lib/contratos";
import { empresaAtiva } from "@/lib/empresa-ativa";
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

export const metadata: Metadata = { title: "Pedidos" };

const FILTROS = [
  {
    chave: "andamento",
    rotulo: "Em andamento",
    estados: ["triagem", "em_producao"],
  },
  { chave: "concluidos", rotulo: "Concluídos", estados: ["concluido"] },
  { chave: "cancelados", rotulo: "Cancelados", estados: ["cancelado"] },
] as const;

export default function PedidosDoClientePage({
  searchParams,
}: PageProps<"/portal/pedidos">) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const { filtro: bruto } = await searchParams;
  const filtro = FILTROS.find((f) => f.chave === bruto) ?? FILTROS[0];
  const { empresas, ativa } = await empresaAtiva();
  const empresaId = empresas.length > 1 ? ativa?.id : undefined;
  const supabase = await criarClienteServidor();
  const [{ data: pedidos }, { data: pecas }, { data: acessos }] =
    await Promise.all([
      supabase
        .from("pedidos")
        .select(
          "id, numero, titulo, estado, prazo_prometido, prazo_sugerido, prazo_situacao, prazo_justificativa, criado_em",
        )
        .match(empresaId ? { cliente_id: empresaId } : {})
        .is("excluido_em", null)
        .in("estado", [...filtro.estados])
        .order("numero", { ascending: false })
        .limit(200),
      supabase
        .from("pecas")
        .select("pedido_id, status")
        .match(empresaId ? { cliente_id: empresaId } : {})
        .is("excluido_em", null)
        .limit(1000),
      supabase
        .from("acessos_cliente")
        .select("id")
        .eq("pode_solicitar", true)
        .match(empresaId ? { cliente_id: empresaId } : {})
        .is("excluido_em", null)
        .limit(1),
    ]);
  const podeSolicitar = (acessos?.length ?? 0) > 0;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Pedidos</h1>
          <p className="text-sm text-muted-foreground">
            Tudo o que você pediu e em que fase está.
          </p>
        </div>
        {podeSolicitar && (
          <Link
            href="/portal/pedidos/novo"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Fazer um pedido
          </Link>
        )}
      </header>
      <nav aria-label="Filtro" className="flex flex-wrap gap-1.5">
        {FILTROS.map((f) => (
          <Link
            key={f.chave}
            href={`/portal/pedidos?filtro=${f.chave}`}
            aria-current={f.chave === filtro.chave ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              f.chave === filtro.chave
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            {f.rotulo}
          </Link>
        ))}
      </nav>
      {pedidos?.length ? (
        <ul className="overflow-hidden rounded-xl border bg-card">
          {pedidos.map((p) => {
            const fase = faseDoCliente(
              p.estado as EstadoPedido,
              (pecas ?? [])
                .filter((x) => x.pedido_id === p.id)
                .map((x) => String(x.status)),
            );
            return (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-3 border-b px-4 py-3 text-sm last:border-0"
              >
                <span className="text-muted-foreground">#{p.numero}</span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/portal/pedidos/${p.id}`}
                    className="block truncate font-medium hover:underline"
                  >
                    {p.titulo}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    Pedido em {dataBr(String(p.criado_em).slice(0, 10))}
                    {textoPrazoCliente(
                      {
                        prazo_prometido: p.prazo_prometido as string | null,
                        prazo_sugerido: p.prazo_sugerido as string | null,
                        prazo_situacao: p.prazo_situacao as string | null,
                        prazo_justificativa: p.prazo_justificativa as
                          string | null,
                      },
                      dataBr,
                    ) &&
                      ` · ${textoPrazoCliente({ prazo_prometido: p.prazo_prometido as string | null, prazo_sugerido: p.prazo_sugerido as string | null, prazo_situacao: p.prazo_situacao as string | null, prazo_justificativa: p.prazo_justificativa as string | null }, dataBr)}`}
                  </div>
                </div>
                {p.estado === "triagem" && (
                  <Link
                    href={`/portal/pedidos/${p.id}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Editar
                  </Link>
                )}
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    COR_ESTADO_PEDIDO[p.estado as EstadoPedido],
                  )}
                >
                  {ROTULO_FASE[fase]}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
          Nenhum pedido aqui.
        </p>
      )}
    </div>
  );
}
