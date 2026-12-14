import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ROTULO_CATEGORIA_DESPESA,
  mesValido,
  somarDespesas,
  totaisPorCategoria,
} from "@/lib/diarias";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarDespesas } from "./dados";

export const metadata: Metadata = { title: "Despesas das diárias" };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function DespesasDasDiariasPage({
  searchParams,
}: PageProps<"/diarias/despesas">) {
  const sp = await searchParams;
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "contratos.ver")
  )
    notFound();

  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const mes = mesValido(um(sp.mes), hoje);
  const clienteId =
    um(sp.cliente) && /^[0-9a-f-]{36}$/i.test(um(sp.cliente)!)
      ? um(sp.cliente)!
      : null;

  const supabase = await criarClienteServidor();
  const [{ linhas, diarias }, { data: clientes }] = await Promise.all([
    carregarDespesas(mes, clienteId),
    supabase
      .from("clientes")
      .select("id, nome")
      .is("excluido_em", null)
      .order("nome")
      .limit(500),
  ]);
  const porCategoria = totaisPorCategoria(linhas);
  const total = somarDespesas(linhas);
  const sem = diarias.filter(
    (d) => !linhas.some((l) => l.diaria_id === d.id),
  ).length;
  const consulta = new URLSearchParams({
    mes,
    ...(clienteId ? { cliente: clienteId } : {}),
  }).toString();

  return (
    <>
      <Link
        href="/diarias"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Diárias
      </Link>
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            Despesas das diárias
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O que cada diária confirmada ou realizada custou, por mês. Só a
            equipe vê este relatório.
          </p>
        </div>
        <Link
          href={`/diarias/despesas/relatorio?${consulta}`}
          className="inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted"
        >
          <FileText className="size-4" /> Relatório para imprimir
        </Link>
        <a
          href={`/diarias/despesas/csv?${consulta}`}
          className="inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted"
        >
          <Download className="size-4" /> Baixar planilha (CSV)
        </a>
      </header>

      <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Mês
          <input
            type="month"
            name="mes"
            defaultValue={mes}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Cliente
          <select
            name="cliente"
            defaultValue={clienteId ?? ""}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground"
          >
            <option value="">Todos</option>
            {(clientes ?? []).map((c) => (
              <option key={c.id as string} value={c.id as string}>
                {c.nome as string}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-9 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted"
        >
          Ver
        </button>
      </form>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total do mês</p>
          <p className="mt-1 text-2xl font-bold">{dinheiro(total)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {diarias.length} diária{diarias.length === 1 ? "" : "s"}
            {sem > 0 && ` · ${sem} sem despesa lançada`}
          </p>
        </div>
        {(
          Object.keys(
            ROTULO_CATEGORIA_DESPESA,
          ) as (keyof typeof ROTULO_CATEGORIA_DESPESA)[]
        )
          .filter((k) => porCategoria[k] > 0)
          .map((k) => (
            <div key={k} className="rounded-xl border bg-card p-4">
              <p className="text-xs text-muted-foreground">
                {ROTULO_CATEGORIA_DESPESA[k]}
              </p>
              <p className="mt-1 text-xl font-semibold">
                {dinheiro(porCategoria[k])}
              </p>
            </div>
          ))}
      </section>

      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma despesa lançada neste período.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Cliente</th>
                <th className="px-3 py-2 font-medium">Local</th>
                <th className="px-3 py-2 font-medium">Categoria</th>
                <th className="px-3 py-2 font-medium">Descrição</th>
                <th className="px-3 py-2 text-right font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="px-3 py-2 whitespace-nowrap">
                    {dataBr(l.data)}
                  </td>
                  <td className="px-3 py-2">{l.cliente}</td>
                  <td className="px-3 py-2">{l.local}</td>
                  <td className="px-3 py-2">
                    {ROTULO_CATEGORIA_DESPESA[l.categoria]}
                  </td>
                  <td className="px-3 py-2">{l.descricao}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {dinheiro(l.valor)}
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
