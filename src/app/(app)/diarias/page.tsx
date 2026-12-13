import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileBarChart2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  COR_STATUS_DIARIA,
  ROTULO_CATEGORIA_DESPESA,
  ROTULO_COBERTURA,
  ROTULO_PERIODO,
  ROTULO_STATUS_DIARIA,
  somarDespesas,
} from "@/lib/diarias";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { decidirDiaria, lancarDespesa, removerDespesa } from "./actions";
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
type DespesaLinha = {
  id: string;
  diaria_id: string;
  categoria: keyof typeof ROTULO_CATEGORIA_DESPESA;
  descricao: string;
  valor: number | string;
};

const seletor = "h-9 rounded-md border border-input bg-card px-2 text-sm";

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
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const [{ data: lista }, { data: despesasBd }, { data: clientes }] =
    await Promise.all([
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
        .order("data")
        .limit(200),
      verDespesas
        ? supabase
            .from("diaria_despesas")
            .select("id, diaria_id, categoria, descricao, valor")
            .order("criado_em")
        : Promise.resolve({ data: [] as DespesaLinha[] }),
      supabase
        .from("clientes")
        .select("id, nome")
        .in("status", ["ativo", "prospect"])
        .is("excluido_em", null)
        .order("nome")
        .limit(500),
    ]);
  const diarias = (lista ?? []) as unknown as Diaria[];
  const despesas = (despesasBd ?? []) as DespesaLinha[];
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
              <FormAcao
                key={x.id}
                acao={removerDespesa}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <input type="hidden" name="id" value={x.id} />
                <span className="min-w-0 flex-1">
                  {ROTULO_CATEGORIA_DESPESA[x.categoria]} · {x.descricao}
                </span>
                <span>{dinheiro(x.valor)}</span>
                {decide && <BotaoEnviar variante="ghost">Remover</BotaoEnviar>}
              </FormAcao>
            ))}
            {decide && (
              <FormAcao
                acao={lancarDespesa}
                limparAoSalvar
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="diaria" value={d.id} />
                <select
                  name="categoria"
                  defaultValue="hospedagem"
                  className={seletor}
                  aria-label="Categoria"
                >
                  {Object.entries(ROTULO_CATEGORIA_DESPESA).map(([v, r]) => (
                    <option key={v} value={v}>
                      {r}
                    </option>
                  ))}
                </select>
                <Input
                  name="descricao"
                  maxLength={200}
                  required
                  className="min-w-40 flex-1"
                  placeholder="Descrição"
                  aria-label="Descrição da despesa"
                />
                <Input
                  name="valor"
                  inputMode="decimal"
                  required
                  className="w-28"
                  placeholder="Valor"
                  aria-label="Valor"
                />
                <BotaoEnviar variante="secondary">Registrar</BotaoEnviar>
              </FormAcao>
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
      {cria && (clientes?.length ?? 0) > 0 && (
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
