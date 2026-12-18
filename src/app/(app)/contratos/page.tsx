import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import {
  STATUS_CONTRATO,
  competenciaAtual,
  dataBr,
  diasParaFim,
  dinheiro,
  situacaoFranquia,
  type Saldo,
} from "@/lib/contratos";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contratos" };

const COR_STATUS: Record<keyof typeof STATUS_CONTRATO, string> = {
  rascunho: "bg-muted text-muted-foreground",
  ativo: "bg-accent text-accent-foreground",
  encerrado: "bg-muted text-muted-foreground",
  cancelado: "bg-red-50 text-red-700",
};

type Linha = {
  id: string;
  cliente_id: string;
  titulo: string;
  status: keyof typeof STATUS_CONTRATO;
  vigencia_inicio: string;
  vigencia_fim: string | null;
  valor_mensal: number | string | null;
};

export default async function ContratosGeralPage() {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "contratos.ver")
  )
    notFound();

  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  const [{ data: contratosBd }, { data: clientes }] = await Promise.all([
    supabase
      .from("contratos")
      .select(
        "id, cliente_id, titulo, status, vigencia_inicio, vigencia_fim, valor_mensal",
      )
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .match(foco ? { cliente_id: foco } : {})
      .order("vigencia_fim", { ascending: true, nullsFirst: false }),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null),
  ]);
  const contratos = (contratosBd ?? []) as Linha[];
  const atual = competenciaAtual();
  const { data: saldosBd } = contratos.length
    ? await supabase
        .from("saldo_contrato")
        .select("*")
        .eq("agencia_id", ativo.agencia.id)
        .in("competencia", [atual, "vigencia"])
    : { data: [] };
  const saldos = (saldosBd ?? []) as (Saldo & { contrato_id: string })[];

  const linhas = contratos.map((c) => {
    const s = saldos.filter((x) => x.contrato_id === c.id);
    return {
      ...c,
      cliente: clientes?.find((x) => x.id === c.cliente_id)?.nome ?? "—",
      itens: s.length,
      emAlerta: s.filter((x) => situacaoFranquia(x) === "alerta").length,
      excedentes: s.filter((x) => situacaoFranquia(x) === "excedente").length,
      dias: c.status === "ativo" ? diasParaFim(c.vigencia_fim) : null,
    };
  });

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Contratos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Franquia do mês, alertas e vigências de todos os clientes. Para criar
          ou editar, abra o cliente.
        </p>
      </header>

      <section
        aria-label="Contratos"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <ul>
          {linhas.map((l) => (
            <li key={l.id} className="border-b last:border-0">
              <Link
                href={`/clientes/${l.cliente_id}/contratos`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1 basis-56">
                  <div className="truncate font-medium">{l.titulo}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {l.cliente} · {dataBr(l.vigencia_inicio)} a{" "}
                    {l.vigencia_fim ? dataBr(l.vigencia_fim) : "sem fim"}
                    {l.valor_mensal !== null &&
                      ` · ${dinheiro(l.valor_mensal)}/mês`}
                  </div>
                </div>
                {l.dias !== null && l.dias <= 60 && (
                  <span className="flex items-center gap-1 text-xs font-medium text-amber-800">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {l.dias < 0 ? "vencido" : `vence em ${l.dias} dias`}
                  </span>
                )}
                {l.excedentes > 0 && (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                    {l.excedentes} {l.excedentes === 1 ? "item" : "itens"} em
                    excedente
                  </span>
                )}
                {l.emAlerta > 0 && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                    {l.emAlerta} no alerta
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  {l.itens} {l.itens === 1 ? "item" : "itens"}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    COR_STATUS[l.status],
                  )}
                >
                  {STATUS_CONTRATO[l.status]}
                </span>
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
          {!linhas.length && (
            <li className="px-5 py-8 text-center text-sm text-muted-foreground">
              Nenhum contrato ainda. Crie o primeiro na ficha de um cliente.
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
