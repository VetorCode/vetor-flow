import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, Signature } from "lucide-react";
import { assinaturaDoPortal } from "@/lib/assinatura-portal";
import { dataBr } from "@/lib/contratos";
import { empresaAtiva } from "@/lib/empresa-ativa";
import {
  COR_ESTADO_PEDIDO,
  ROTULO_FASE,
  STATUS_PECA,
  faseDoCliente,
  hojeIso,
  type EstadoPedido,
  type StatusPeca,
} from "@/lib/pedidos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Painel" };

export default function PainelDoClientePage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo />
    </Suspense>
  );
}

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function Conteudo() {
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const { empresas, ativa } = await empresaAtiva();
  const empresaId = empresas.length > 1 ? ativa?.id : undefined;
  const supabase = await criarClienteServidor();
  const hoje = hojeIso();
  const [{ data: pedidos }, { data: pecas }, assinatura] = await Promise.all([
    supabase
      .from("pedidos")
      .select("id, numero, titulo, estado, prazo_prometido, criado_em")
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .order("numero", { ascending: false })
      .limit(300),
    supabase
      .from("pecas")
      .select("id, pedido_id, titulo, plataforma, data_publicacao, status")
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .limit(500),
    assinaturaDoPortal(),
  ]);
  const listaPecas = pecas ?? [];
  const listaPedidos = pedidos ?? [];
  const aprovar = listaPecas.filter((p) => p.status === "aprovacao_cliente");
  const ajuste = listaPecas.filter((p) => p.status === "em_ajuste");
  const emAndamento = listaPedidos.filter((p) =>
    ["triagem", "em_producao"].includes(String(p.estado)),
  );
  const fim = somarDias(hoje, 7);
  const proximas = listaPecas.filter(
    (p) =>
      p.data_publicacao &&
      String(p.data_publicacao) >= hoje &&
      String(p.data_publicacao) <= fim,
  );
  const mes = hoje.slice(0, 7);
  const aprovadasNoMes = listaPecas.filter(
    (p) =>
      ["aprovada", "publicada", "concluida"].includes(String(p.status)) &&
      p.data_publicacao &&
      String(p.data_publicacao).startsWith(mes),
  );

  const cartoes = [
    {
      rotulo: "Aguardando sua aprovação",
      valor: aprovar.length,
      href: "/",
      destaque: aprovar.length > 0,
    },
    { rotulo: "Em ajuste", valor: ajuste.length, href: "/" },
    {
      rotulo: "Pedidos em andamento",
      valor: emAndamento.length,
      href: "/portal/pedidos",
    },
    {
      rotulo: "Publicações nos próximos 7 dias",
      valor: proximas.length,
      href: "/portal/producao",
    },
    {
      rotulo: "Aprovadas neste mês",
      valor: aprovadasNoMes.length,
      href: "/portal/producao",
    },
  ];
  const proximasOrdenadas = listaPecas
    .filter((p) => p.data_publicacao && String(p.data_publicacao) >= hoje)
    .slice(0, 5);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">
          {ativa ? `Painel · ${ativa.nome}` : "Painel"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {pessoa.nome.split(" ")[0]}, este é o resumo do trabalho da sua
          empresa com {ativo.agencia.nome}.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {cartoes.map((c) => (
          <Link
            key={c.rotulo}
            href={c.href}
            className={cn(
              "flex flex-col gap-1 rounded-xl border bg-card p-4 hover:bg-muted/50",
              c.destaque && "border-amber-300 bg-amber-50",
            )}
          >
            <span className="text-3xl font-bold tracking-tight">{c.valor}</span>
            <span className="text-xs text-muted-foreground">{c.rotulo}</span>
          </Link>
        ))}
      </div>

      {assinatura.estado === "disponivel" && (
        <Link
          href="/portal/assinatura"
          className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/50"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Signature className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">
              Assinaturas de e-mail
            </span>
            <span className="block text-xs text-muted-foreground">
              {assinatura.clienteOpera
                ? "Edite o modelo da empresa e crie a assinatura de cada pessoa."
                : "Gere a sua assinatura no modelo da empresa."}
            </span>
          </span>
          <ChevronRight
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        </Link>
      )}

      {aprovar.length > 0 && (
        <section aria-labelledby="p-aprovar" className="flex flex-col gap-2">
          <h2 id="p-aprovar" className="text-base font-semibold">
            Precisam da sua aprovação
          </h2>
          <ul className="overflow-hidden rounded-xl border bg-card">
            {aprovar.slice(0, 5).map((p) => (
              <li key={p.id} className="border-b last:border-0">
                <Link
                  href={`/portal/pecas/${p.id}`}
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p.titulo}</div>
                    {p.data_publicacao && (
                      <div className="text-xs text-muted-foreground">
                        publica em {dataBr(String(p.data_publicacao))}
                      </div>
                    )}
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                    Revisar
                  </span>
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="p-ped" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 id="p-ped" className="text-base font-semibold">
              Pedidos recentes
            </h2>
            <Link
              href="/portal/pedidos"
              className="text-sm text-primary hover:underline"
            >
              Ver todos
            </Link>
          </div>
          {listaPedidos.length ? (
            <ul className="overflow-hidden rounded-xl border bg-card">
              {listaPedidos.slice(0, 5).map((p) => {
                const fase = faseDoCliente(
                  p.estado as EstadoPedido,
                  listaPecas
                    .filter((x) => x.pedido_id === p.id)
                    .map((x) => String(x.status)),
                );
                return (
                  <li
                    key={p.id}
                    className="flex items-center gap-3 border-b px-4 py-3 text-sm last:border-0"
                  >
                    <span className="text-muted-foreground">#{p.numero}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {p.titulo}
                    </span>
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
              Nenhum pedido ainda.
            </p>
          )}
        </section>

        <section aria-labelledby="p-pub" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 id="p-pub" className="text-base font-semibold">
              Próximas publicações
            </h2>
            <Link
              href="/portal/producao"
              className="text-sm text-primary hover:underline"
            >
              Ver publicações
            </Link>
          </div>
          {proximasOrdenadas.length ? (
            <ul className="overflow-hidden rounded-xl border bg-card">
              {proximasOrdenadas.map((p) => (
                <li key={p.id} className="border-b last:border-0">
                  <Link
                    href={`/portal/pecas/${p.id}`}
                    className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
                  >
                    <span className="w-12 shrink-0 font-medium">
                      {dataBr(String(p.data_publicacao)).slice(0, 5)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {p.titulo}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs">
                      {STATUS_PECA[p.status as StatusPeca]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
              Nenhuma publicação marcada.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
