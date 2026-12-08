import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import { COR_ESTADO_PEDIDO, ESTADO_PEDIDO, PRIORIDADE, type EstadoPedido, type Prioridade } from "@/lib/pedidos";
import { dataBr } from "@/lib/contratos";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pedidos" };

const FILTROS = [
  { chave: "abertos", rotulo: "Abertos", estados: ["triagem", "em_producao"] },
  { chave: "triagem", rotulo: "Triagem", estados: ["triagem"] },
  { chave: "producao", rotulo: "Em produção", estados: ["em_producao"] },
  { chave: "concluidos", rotulo: "Concluídos", estados: ["concluido"] },
  { chave: "cancelados", rotulo: "Cancelados", estados: ["cancelado"] },
] as const;

type Linha = {
  id: string;
  numero: number;
  cliente_id: string;
  titulo: string;
  estado: EstadoPedido;
  prioridade: Prioridade;
  prazo_prometido: string | null;
};

export default async function PedidosPage({ searchParams }: PageProps<"/pedidos">) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const podeCriar = temPermissao(ativo.cargo.permissoes, "pedidos.criar");
  const { filtro: filtroBruto, cliente: clienteBruto } = await searchParams;
  const filtro = FILTROS.find((f) => f.chave === filtroBruto) ?? FILTROS[0];
  const cliente = typeof clienteBruto === "string" && /^[0-9a-f-]{36}$/i.test(clienteBruto) ? clienteBruto : null;

  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("pedidos")
    .select("id, numero, cliente_id, titulo, estado, prioridade, prazo_prometido")
    .eq("agencia_id", ativo.agencia.id)
    .is("excluido_em", null)
    .in("estado", [...filtro.estados])
    .order("numero", { ascending: false })
    .limit(200);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  const [{ data: pedidosBd }, { data: clientes }] = await Promise.all([
    consulta,
    supabase.from("clientes").select("id, nome").eq("agencia_id", ativo.agencia.id).is("excluido_em", null).order("nome"),
  ]);
  const pedidos = (pedidosBd ?? []) as Linha[];
  const { data: pecas } = pedidos.length
    ? await supabase.from("pecas").select("pedido_id, status").in("pedido_id", pedidos.map((p) => p.id)).is("excluido_em", null)
    : { data: [] };

  const href = (f: string, c: string | null) => `/pedidos?filtro=${f}${c ? `&cliente=${c}` : ""}`;

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Pedidos</h1>
          <p className="mt-1 text-sm text-muted-foreground">O que está entrando, em produção e entregue, de todos os clientes.</p>
        </div>
        {podeCriar && (
          <Link
            href={cliente ? `/pedidos/novo?cliente=${cliente}` : "/pedidos/novo"}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" /> Novo pedido
          </Link>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Filtrar por estado" className="flex flex-1 flex-wrap gap-1">
          {FILTROS.map((f) => (
            <Link
              key={f.chave}
              href={href(f.chave, cliente)}
              aria-current={f.chave === filtro.chave ? "page" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm",
                f.chave === filtro.chave ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f.rotulo}
            </Link>
          ))}
        </nav>
        <form action="/pedidos" className="flex items-center gap-2">
          <input type="hidden" name="filtro" value={filtro.chave} />
          <label htmlFor="cliente" className="sr-only">
            Cliente
          </label>
          <select id="cliente" name="cliente" defaultValue={cliente ?? ""} className={cn(seletor, "h-9 w-56")}>
            <option value="">Todos os clientes</option>
            {(clientes ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <button type="submit" className="h-9 rounded-md border px-3 text-sm font-semibold hover:bg-muted">
            Filtrar
          </button>
        </form>
      </div>

      <section aria-label="Pedidos" className="overflow-hidden rounded-xl border bg-card">
        <ul>
          {pedidos.map((p) => {
            const doPedido = (pecas ?? []).filter((x) => x.pedido_id === p.id);
            const feitas = doPedido.filter((x) => x.status === "concluida").length;
            const validas = doPedido.filter((x) => x.status !== "cancelada").length;
            return (
              <li key={p.id} className="border-b last:border-0">
                <Link href={`/pedidos/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-muted/50">
                  <span className="w-12 text-sm font-semibold text-muted-foreground">#{p.numero}</span>
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="truncate font-medium">{p.titulo}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {clientes?.find((c) => c.id === p.cliente_id)?.nome ?? "—"}
                      {p.prazo_prometido && ` · prazo ${dataBr(p.prazo_prometido)}`}
                    </div>
                  </div>
                  {(p.prioridade === "alta" || p.prioridade === "urgente") && (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">{PRIORIDADE[p.prioridade]}</span>
                  )}
                  <span className="text-xs text-muted-foreground">{validas ? `${feitas}/${validas} peças` : "sem peças"}</span>
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", COR_ESTADO_PEDIDO[p.estado])}>{ESTADO_PEDIDO[p.estado]}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
          {!pedidos.length && (
            <li className="px-5 py-8 text-center text-sm text-muted-foreground">
              Nenhum pedido {filtro.chave === "abertos" ? "aberto" : "neste filtro"}.
              {podeCriar && filtro.chave === "abertos" ? " Crie o primeiro com o botão acima." : ""}
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
