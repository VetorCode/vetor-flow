import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  COR_STATUS_PROPOSTA,
  ROTULO_SITUACAO,
  ROTULO_STATUS_PROPOSTA,
  STATUS_EM_ABERTO,
  diasParada,
  situacaoDaProposta,
  totaisDaProposta,
  valorFinalDaProposta,
  type StatusProposta,
} from "@/lib/propostas";
import { cn } from "@/lib/utils";
import { CopiarLink, Duplicar, SeletorStatus } from "./acoes-lista";
import { carregarPropostas } from "./dados";

export const metadata: Metadata = { title: "Propostas" };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function PropostasPage({
  searchParams,
}: PageProps<"/propostas">) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Propostas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monte, envie o link e acompanhe. Aprovada, a proposta vira cliente e
            contrato em rascunho.
          </p>
        </div>
        <Link href="/propostas/nova" className={buttonVariants({ size: "sm" })}>
          <Plus className="size-4" /> Nova proposta
        </Link>
      </header>
      <Suspense
        fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { propostas } = await carregarPropostas();
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  const busca = (um(sp.q) ?? "").trim().toLowerCase();
  const filtro = um(sp.status) ?? "";
  const mostrarRecusadas = um(sp.recusadas) === "1" || filtro === "recusada";

  const valores = (p: (typeof propostas)[number]) => totaisDaProposta(p.itens);
  const valorFinal = (p: (typeof propostas)[number]) =>
    valorFinalDaProposta(p.itens);

  // As somas do resumo seguem os filtros: a busca vale para todos os cartões; o filtro de
  // status e "mostrar recusadas" valem para o cartão "Total".
  const porBusca = propostas.filter(
    (p) =>
      !busca ||
      p.destinatario.toLowerCase().includes(busca) ||
      (p.lead ?? "").toLowerCase().includes(busca) ||
      p.titulo.toLowerCase().includes(busca),
  );
  const visiveis = porBusca.filter(
    (p) =>
      (!filtro || p.status === filtro) &&
      (mostrarRecusadas || p.status !== "recusada"),
  );
  const abertas = porBusca.filter((p) => STATUS_EM_ABERTO.includes(p.status));
  const aprovadas = porBusca.filter((p) => p.status === "aprovada");
  const recusadas = porBusca.filter((p) => p.status === "recusada");
  const soma = (l: typeof propostas, k: "mensal" | "unico") =>
    l.reduce((t, p) => t + valores(p)[k], 0);
  const somaFinal = (l: typeof propostas) =>
    l.reduce((t, p) => t + (valorFinal(p)?.total ?? 0), 0);
  const semPrazo = (l: typeof propostas) =>
    l.reduce((t, p) => t + (valorFinal(p)?.semPrazo ?? 0), 0);
  const decididas = aprovadas.length + recusadas.length;
  const taxa = decididas
    ? Math.round((aprovadas.length / decididas) * 100)
    : null;

  const aviso = (l: typeof propostas) =>
    semPrazo(l) > 0
      ? ` · ${semPrazo(l)} serviço(s) mensal(is) sem prazo, fora do valor final`
      : "";
  const resumo: [string, string, string?][] = [
    [
      "Total (conforme os filtros)",
      dinheiro(somaFinal(visiveis)),
      `${visiveis.length} proposta${visiveis.length === 1 ? "" : "s"} · ${dinheiro(soma(visiveis, "mensal"))}/mês · ${dinheiro(soma(visiveis, "unico"))} único${aviso(visiveis)}`,
    ],
    [
      "Em aberto",
      dinheiro(somaFinal(abertas)),
      `${abertas.length} proposta${abertas.length === 1 ? "" : "s"} · ${dinheiro(soma(abertas, "mensal"))}/mês · ${dinheiro(soma(abertas, "unico"))} único${aviso(abertas)}`,
    ],
    [
      "Aprovadas",
      dinheiro(somaFinal(aprovadas)),
      `${aprovadas.length} proposta${aprovadas.length === 1 ? "" : "s"} · ${dinheiro(soma(aprovadas, "mensal"))}/mês · ${dinheiro(soma(aprovadas, "unico"))} único${aviso(aprovadas)}`,
    ],
    [
      "Taxa de aprovação",
      taxa === null ? "—" : `${taxa}%`,
      `${aprovadas.length} de ${decididas} decididas · ${recusadas.length} recusada${recusadas.length === 1 ? "" : "s"}`,
    ],
  ];

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {resumo.map(([rotulo, valor, detalhe]) => (
          <Card key={rotulo} className="gap-1 p-4">
            <p className="text-xs text-muted-foreground">{rotulo}</p>
            <p className="text-2xl font-bold tabular-nums">{valor}</p>
            {detalhe && (
              <p className="text-xs text-muted-foreground">{detalhe}</p>
            )}
          </Card>
        ))}
      </div>

      <form className="flex flex-wrap items-end gap-2" role="search">
        <Input
          name="q"
          defaultValue={um(sp.q) ?? ""}
          placeholder="Buscar empresa ou título"
          aria-label="Buscar"
          className="h-9 w-56"
        />
        <select
          name="status"
          defaultValue={filtro}
          aria-label="Status"
          className="h-9 rounded-md border border-input bg-card px-2 text-sm"
        >
          <option value="">Todos os status</option>
          {(Object.keys(ROTULO_STATUS_PROPOSTA) as StatusProposta[]).map(
            (s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS_PROPOSTA[s]}
              </option>
            ),
          )}
        </select>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="recusadas"
            value="1"
            defaultChecked={mostrarRecusadas}
          />
          Mostrar recusadas
        </label>
        <button
          type="submit"
          className={buttonVariants({ size: "sm", variant: "outline" })}
        >
          Filtrar
        </button>
      </form>

      {visiveis.length === 0 ? (
        <Card className="items-center py-10 text-center">
          <p className="text-sm text-muted-foreground">
            {propostas.length === 0
              ? "Nenhuma proposta ainda. Comece por “Nova proposta”."
              : "Nada com esses filtros."}
          </p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {visiveis.map((p) => {
            const sit = situacaoDaProposta(p.status, p.validade_ate, hoje);
            const v = valores(p);
            const parada = STATUS_EM_ABERTO.includes(p.status)
              ? diasParada(p.atualizado_em, hoje)
              : 0;
            return (
              <li key={p.id}>
                <Card className="gap-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/propostas/${p.id}`}
                        className="text-base font-semibold hover:underline"
                      >
                        {p.destinatario}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        #{p.numero} · {p.titulo}
                      </p>
                      {p.lead_id && p.lead && (
                        <p className="text-xs text-muted-foreground">
                          Lead:{" "}
                          <Link
                            href={`/leads/${p.lead_id}`}
                            className="underline"
                          >
                            {p.lead}
                          </Link>
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        COR_STATUS_PROPOSTA[sit],
                      )}
                    >
                      {ROTULO_SITUACAO[sit]}
                    </span>
                  </div>
                  <p className="text-sm tabular-nums">
                    {v.mensal > 0 && <>{dinheiro(v.mensal)}/mês</>}
                    {v.mensal > 0 && v.unico > 0 && " + "}
                    {v.unico > 0 && <>{dinheiro(v.unico)} único</>}
                    {v.mensal === 0 && v.unico === 0 && "Sem valor"}
                    {valorFinal(p) && (
                      <strong>
                        {" "}
                        · valor final {dinheiro(valorFinal(p)!.total)}
                      </strong>
                    )}
                    <span className="text-muted-foreground">
                      {" "}
                      · {p.itens.length} serviço
                      {p.itens.length === 1 ? "" : "s"}
                      {p.validade_ate
                        ? ` · válida até ${dataBr(p.validade_ate)}`
                        : ""}
                      {` · atualizada em ${dataBr(p.atualizado_em.slice(0, 10))}`}
                    </span>
                  </p>
                  {parada > 0 && (
                    <p className="text-xs font-medium text-amber-700">
                      {parada} dias sem alterações. Vale um retorno.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <SeletorStatus id={p.id} status={p.status} />
                    <CopiarLink slug={p.slug} />
                    <Link
                      href={`/propostas/${p.id}`}
                      className={buttonVariants({
                        size: "sm",
                        variant: "outline",
                      })}
                    >
                      Abrir
                    </Link>
                    {!["aprovada", "recusada"].includes(p.status) && (
                      <Link
                        href={`/propostas/${p.id}/editar`}
                        className={buttonVariants({
                          size: "sm",
                          variant: "outline",
                        })}
                      >
                        Editar
                      </Link>
                    )}
                    <Duplicar id={p.id} />
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
