import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ClipboardList, FileBarChart2, FileText } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  COR_STATUS_DIARIA,
  ROTULO_COBERTURA,
  ROTULO_PERIODO,
  ROTULO_STATUS_DIARIA,
  somarDespesas,
} from "@/lib/diarias";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { cn } from "@/lib/utils";
import { decidirDiaria } from "./actions";
import { DespesaLinha } from "./despesa-linha";
import {
  FormularioDespesa,
  type DespesaParaEditar,
} from "./formulario-despesa";
import { FormularioDiaria } from "./formulario-diaria";

export const metadata: Metadata = { title: "Diárias" };

type Diaria = {
  id: string;
  cliente_id: string;
  data: string;
  periodo: keyof typeof ROTULO_PERIODO;
  local: string;
  descricao: string;
  cobertura: keyof typeof ROTULO_COBERTURA;
  valor: number | string | null;
  status: keyof typeof ROTULO_STATUS_DIARIA;
  nota: string | null;
  clientes: { nome: string } | { nome: string }[] | null;
};
type DespesaBd = {
  id: string;
  diaria_id: string;
  categoria: DespesaParaEditar["categoria"];
  descricao: string;
  valor: number | string;
  comprovante_caminho: string | null;
  painel_antes_caminho: string | null;
  painel_depois_caminho: string | null;
  foto_adicional_caminho: string | null;
  gps_latitude: number | string | null;
  gps_longitude: number | string | null;
};

export default async function DiariasPage() {
  const { ativo } = await obterSessao();
  const perms = ativo?.cargo.permissoes;
  const decide = temPermissao(perms, "pedidos.triar");
  const cria = temPermissao(perms, "pedidos.criar");
  // o aviso de diária leva a /diarias; o cliente tem a própria tela
  if (ativo?.cargo.tipo === "cliente") redirect("/portal/diarias");
  if (!ativo || ativo.cargo.tipo !== "equipe" || (!decide && !cria)) notFound();
  const verDespesas = temPermissao(perms, "contratos.ver");

  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const [
    { data: lista },
    { data: despesasBd },
    { data: clientesTodos },
    { data: comAudiovisual },
  ] = await Promise.all([
    supabase
      .from("diarias")
      .select(
        "id, cliente_id, data, periodo, local, descricao, cobertura, valor, status, nota, clientes(nome)",
      )
      .gte(
        "data",
        new Date(new Date(`${hoje}T00:00:00Z`).getTime() - 60 * 86400000)
          .toISOString()
          .slice(0, 10),
      )
      .match(foco ? { cliente_id: foco } : {})
      .order("data")
      .limit(200),
    verDespesas
      ? supabase
          .from("diaria_despesas")
          .select(
            "id, diaria_id, categoria, descricao, valor, comprovante_caminho, painel_antes_caminho, painel_depois_caminho, foto_adicional_caminho, gps_latitude, gps_longitude",
          )
          .order("criado_em")
      : Promise.resolve({ data: [] as DespesaBd[] }),
    supabase
      .from("clientes")
      .select("id, nome")
      .in("status", ["ativo", "prospect"])
      .is("excluido_em", null)
      .order("nome")
      .limit(500),
    supabase.rpc("clientes_com_audiovisual"),
  ]);
  const idsComAudiovisual = new Set((comAudiovisual ?? []) as string[]);
  const clientes = (clientesTodos ?? []).filter((c) =>
    idsComAudiovisual.has(c.id as string),
  );
  const diarias = (lista ?? []) as unknown as Diaria[];
  const despesas = ((despesasBd ?? []) as DespesaBd[]).map(
    (x): DespesaParaEditar & { diaria_id: string } => ({
      id: x.id,
      diaria_id: x.diaria_id,
      categoria: x.categoria,
      descricao: x.descricao,
      valor: x.valor,
      comprovante: x.comprovante_caminho,
      painel_antes: x.painel_antes_caminho,
      painel_depois: x.painel_depois_caminho,
      foto_adicional: x.foto_adicional_caminho,
      latitude: x.gps_latitude == null ? null : Number(x.gps_latitude),
      longitude: x.gps_longitude == null ? null : Number(x.gps_longitude),
    }),
  );
  const urlsMapa = await assinarCaminhos(
    despesas.flatMap((x) => [
      x.comprovante,
      x.painel_antes,
      x.painel_depois,
      x.foto_adicional,
    ]),
  );
  const urls = Object.fromEntries(urlsMapa);
  const nomeDe = (d: Diaria) =>
    (Array.isArray(d.clientes) ? d.clientes[0]?.nome : d.clientes?.nome) ??
    "Cliente";
  const pendentes = diarias.filter((d) => d.status === "solicitada");
  const proximas = diarias.filter((d) => d.status === "confirmada");
  const passadas = diarias.filter((d) =>
    ["realizada", "recusada", "cancelada"].includes(d.status),
  );

  function Cartao({ d }: { d: Diaria }) {
    const dessa = despesas.filter((x) => x.diaria_id === d.id);
    return (
      <article className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">
            {nomeDe(d)} · {dataBr(d.data)} · {ROTULO_PERIODO[d.periodo]}
          </h3>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              COR_STATUS_DIARIA[d.status],
            )}
          >
            {ROTULO_STATUS_DIARIA[d.status]}
          </span>
        </div>
        <p className="text-sm">{d.local}</p>
        {!["recusada", "cancelada"].includes(d.status) && (
          <Link
            href={`/diarias/${d.id}`}
            className={cn(
              buttonVariants({ size: "lg" }),
              "w-full justify-center gap-2 sm:w-fit",
            )}
          >
            <ClipboardList className="size-4" /> Preparar diária
          </Link>
        )}
        <p className="text-sm text-muted-foreground">{d.descricao}</p>
        <p className="text-xs text-muted-foreground">
          {ROTULO_COBERTURA[d.cobertura]}
          {d.valor !== null && ` · ${dinheiro(d.valor)}`}
          {d.nota && ` · ${d.nota}`}
        </p>

        {decide && d.status === "solicitada" && (
          <FormAcao
            acao={decidirDiaria}
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="id" value={d.id} />
            {d.cobertura !== "contrato" && (
              <Input
                name="valor"
                inputMode="decimal"
                className="w-36"
                placeholder="Valor (R$)"
                aria-label="Valor da diária"
              />
            )}
            <Input
              name="nota"
              maxLength={1000}
              className="min-w-48 flex-1"
              placeholder="Recado (opcional)"
              aria-label="Recado"
            />
            <BotaoEnviar name="novo" value="confirmada">
              Confirmar
            </BotaoEnviar>
            <BotaoEnviar name="novo" value="recusada" variante="outline">
              Recusar
            </BotaoEnviar>
          </FormAcao>
        )}
        {decide && d.status === "confirmada" && (
          <FormAcao
            acao={decidirDiaria}
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="id" value={d.id} />
            <BotaoEnviar name="novo" value="realizada">
              Marcar como realizada
            </BotaoEnviar>
            <BotaoEnviar name="novo" value="cancelada" variante="outline">
              Cancelar
            </BotaoEnviar>
          </FormAcao>
        )}

        {verDespesas && ["confirmada", "realizada"].includes(d.status) && (
          <div className="mt-1 flex flex-col gap-2 border-t pt-3">
            <p className="text-sm font-medium">
              Despesas
              {dessa.length > 0 && (
                <span className="ml-2 font-normal text-muted-foreground">
                  {dinheiro(somarDespesas(dessa))}
                </span>
              )}
            </p>
            {dessa.map((x) => (
              <DespesaLinha
                key={x.id}
                diariaId={d.id}
                despesa={x}
                urls={urls}
                podeEditar={decide}
              />
            ))}
            {decide && (
              <details className="rounded-lg border bg-muted/20">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                  Registrar despesa
                </summary>
                <div className="p-3 pt-1">
                  <FormularioDespesa diariaId={d.id} />
                </div>
              </details>
            )}
            {dessa.length > 0 && (
              <Link
                href={`/diarias/despesas/relatorio?diaria=${d.id}`}
                className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <FileText className="size-3.5" /> Relatório de despesas desta
                diária
              </Link>
            )}
          </div>
        )}
      </article>
    );
  }

  const bloco = (titulo: string, itens: Diaria[], vazio: string) => (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">
        {titulo}
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          {itens.length}
        </span>
      </h2>
      {itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vazio}</p>
      ) : (
        itens.map((d) => <Cartao key={d.id} d={d} />)
      )}
    </section>
  );

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Diárias</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Agenda da equipe de filmagem: pedidos dos clientes, confirmação e
            despesas de cada diária.
          </p>
        </div>
        {verDespesas && (
          <Link
            href="/diarias/despesas"
            className="inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted"
          >
            <FileBarChart2 className="size-4" /> Relatório de despesas
          </Link>
        )}
      </header>
      {bloco("Aguardando confirmação", pendentes, "Nenhum pedido esperando.")}
      {bloco("Confirmadas", proximas, "Nenhuma diária confirmada.")}
      {cria && clientes.length > 0 && (
        <details className="max-w-xl rounded-xl border bg-card">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
            Pedir diária para um cliente
          </summary>
          <div className="px-1 pb-1">
            <FormularioDiaria
              clientes={clientes as { id: string; nome: string }[]}
              hoje={hoje}
            />
          </div>
        </details>
      )}
      {bloco("Encerradas (últimos 60 dias)", passadas, "Nada por aqui ainda.")}
    </>
  );
}
