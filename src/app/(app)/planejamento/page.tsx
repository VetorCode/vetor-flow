import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { hojeIso } from "@/lib/pedidos";
import { nomeCompetencia } from "@/lib/contratos";
import {
  COR_SITUACAO_MES,
  ROTULO_SITUACAO_MES,
  fimDoMes,
  ordenarPorSituacao,
  resumirMes,
} from "@/lib/planejamento-mensal";
import { inicioDoMes } from "@/lib/painel";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Planejamento do mês" };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function PlanejamentoDoMesPage({
  searchParams,
}: PageProps<"/planejamento">) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();

  const sp = await searchParams;
  const hoje = hojeIso();
  const pedido = Array.isArray(sp.mes) ? sp.mes[0] : sp.mes;
  const mes = pedido && MES.test(pedido) ? pedido : hoje.slice(0, 7);
  const inicio = `${mes}-01`;
  const fim = fimDoMes(mes);
  const anterior = inicioDoMes(inicio, -1).slice(0, 7);
  const proximo = inicioDoMes(inicio, 1).slice(0, 7);

  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  const [{ data: clientes }, { data: planos }, { data: pecas }] =
    await Promise.all([
      supabase
        .from("clientes")
        .select("id, nome")
        .eq("status", "ativo")
        .is("excluido_em", null)
        .match(foco ? { id: foco } : {})
        .order("nome")
        .limit(500),
      supabase
        .from("planejamentos_editoriais")
        .select("cliente_id")
        .eq("nivel", "mensal")
        .is("excluido_em", null)
        .lte("inicio", fim)
        .gte("fim", inicio)
        .limit(2000),
      supabase
        .from("pecas")
        .select("cliente_id, status")
        .is("excluido_em", null)
        .gte("data_publicacao", inicio)
        .lte("data_publicacao", fim)
        .limit(10000),
    ]);

  const comPlano = new Set((planos ?? []).map((p) => p.cliente_id as string));
  const porCliente = new Map<string, { status: string }[]>();
  for (const p of pecas ?? []) {
    const k = p.cliente_id as string;
    porCliente.set(k, [
      ...(porCliente.get(k) ?? []),
      { status: p.status as string },
    ]);
  }
  const linhas = ordenarPorSituacao(
    (clientes ?? []).map((c) => ({
      id: c.id as string,
      cliente: c.nome as string,
      ...resumirMes(
        comPlano.has(c.id as string),
        porCliente.get(c.id as string) ?? [],
      ),
      temPlano: comPlano.has(c.id as string),
    })),
  );
  const contagem = {
    falta: linhas.filter((l) => l.situacao === "falta").length,
    rascunho: linhas.filter((l) => l.situacao === "rascunho").length,
    aprovado: linhas.filter((l) => l.situacao === "aprovado").length,
    publicado: linhas.filter((l) => l.situacao === "publicado").length,
  };

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            Planejamento do mês
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada cliente ativo e em que pé está o mês: o que falta planejar, o
            que está em rascunho e o que já foi publicado.
          </p>
        </div>
        <nav
          aria-label="Mês"
          className="flex items-center gap-1 rounded-lg border bg-card p-1"
        >
          <Link
            href={`/planejamento?mes=${anterior}`}
            aria-label="Mês anterior"
            className="rounded-md p-1.5 hover:bg-muted"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <span className="min-w-36 text-center text-sm font-semibold first-letter:uppercase">
            {nomeCompetencia(mes)}
          </span>
          <Link
            href={`/planejamento?mes=${proximo}`}
            aria-label="Próximo mês"
            className="rounded-md p-1.5 hover:bg-muted"
          >
            <ChevronRight className="size-4" />
          </Link>
        </nav>
      </header>

      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        aria-label="Resumo"
      >
        {(["falta", "rascunho", "aprovado", "publicado"] as const).map((k) => (
          <div key={k} className="rounded-xl border bg-card p-4">
            <div className="text-[13px] text-muted-foreground">
              {ROTULO_SITUACAO_MES[k]}
            </div>
            <div className="mt-1.5 text-[28px] font-bold tabular-nums">
              {contagem[k]}
            </div>
          </div>
        ))}
      </section>

      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum cliente ativo.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Cliente</th>
                <th className="px-3 py-2 font-medium">Situação</th>
                <th className="px-3 py-2 text-right font-medium">
                  Peças do mês
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  Em rascunho
                </th>
                <th className="px-3 py-2 text-right font-medium">Aprovadas</th>
                <th className="px-3 py-2 text-right font-medium">Publicadas</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="px-3 py-2 font-medium">
                    <Link
                      href={`/clientes/${l.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {l.cliente}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        COR_SITUACAO_MES[l.situacao],
                      )}
                    >
                      {ROTULO_SITUACAO_MES[l.situacao]}
                    </span>
                    {!l.temPlano && l.situacao !== "falta" && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        sem plano do mês
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {l.total}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {l.rascunho}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {l.aprovadas}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {l.publicadas}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <Link
                      href={`/clientes/${l.id}/planejamento?ano=${mes.slice(0, 4)}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      Planejamento
                    </Link>
                    {" · "}
                    <Link
                      href={`/producao?cliente=${l.id}&mes=${mes}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      Produção
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
