import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { FormFiltroAuto } from "@/components/form-filtro-auto";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  COR_STATUS_PROPOSTA,
  MESES_PADRAO_RECORRENCIA,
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
  const mostrarContratos = um(sp.contratos) === "1";
  const visao = ["tabela", "quadro"].includes(um(sp.visao) ?? "")
    ? (um(sp.visao) as "tabela" | "quadro")
    : "lista";

  const valores = (p: (typeof propostas)[number]) => totaisDaProposta(p.itens);
  const valorFinal = (p: (typeof propostas)[number]) =>
    valorFinalDaProposta(p.itens, MESES_PADRAO_RECORRENCIA);

  // As somas do resumo seguem os filtros: a busca vale para todos os cartões; o filtro de
  // status e "mostrar recusadas" valem para o cartão "Total".
  const ocultas = propostas.filter((p) => p.contrato_id).length;
  const porBusca = propostas.filter(
    (p) =>
      (mostrarContratos || !p.contrato_id) &&
      (!busca ||
        p.destinatario.toLowerCase().includes(busca) ||
        (p.lead ?? "").toLowerCase().includes(busca) ||
        p.titulo.toLowerCase().includes(busca)),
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

  const hrefVisao = (v: string) => {
    const p = new URLSearchParams();
    for (const k of ["q", "status", "recusadas", "contratos"]) {
      const val = um(sp[k]);
      if (val) p.set(k, val);
    }
    p.set("visao", v);
    return `/propostas?${p.toString()}`;
  };
  const aviso = (l: typeof propostas) =>
    semPrazo(l) > 0
      ? ` · ${semPrazo(l)} serviço(s) mensal(is) sem prazo contado(s) como ${MESES_PADRAO_RECORRENCIA} meses`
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

      <FormFiltroAuto
        action="/propostas"
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="visao" value={visao} />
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
        <label className="flex h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="contratos"
            value="1"
            defaultChecked={mostrarContratos}
          />
          Mostrar as que já viraram contrato
          {ocultas > 0 && !mostrarContratos && ` (${ocultas} ocultas)`}
        </label>
      </FormFiltroAuto>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {visiveis.length} proposta{visiveis.length === 1 ? "" : "s"}
        </p>
        <nav
          aria-label="Forma de ver"
          className="inline-flex rounded-md border border-input p-0.5 text-sm"
        >
          {(["lista", "tabela", "quadro"] as const).map((v) => (
            <Link
              key={v}
              href={hrefVisao(v)}
              aria-current={visao === v ? "page" : undefined}
              className={`rounded px-3 py-1 ${visao === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {v === "lista"
                ? "Resumida"
                : v === "tabela"
                  ? "Tabela"
                  : "Quadro"}
            </Link>
          ))}
        </nav>
      </div>

      {visiveis.length === 0 ? (
        <Card className="items-center py-10 text-center">
          <p className="text-sm text-muted-foreground">
            {propostas.length === 0
              ? "Nenhuma proposta ainda. Comece por “Nova proposta”."
              : "Nada com esses filtros."}
          </p>
        </Card>
      ) : visao === "tabela" ? (
        <Tabela propostas={visiveis} hoje={hoje} />
      ) : visao === "quadro" ? (
        <Quadro propostas={visiveis} hoje={hoje} />
      ) : (
        <Resumidas propostas={visiveis} hoje={hoje} />
      )}
    </>
  );
}

type Linha = Awaited<ReturnType<typeof carregarPropostas>>["propostas"][number];

function valorResumo(p: Linha) {
  const v = totaisDaProposta(p.itens);
  const final = valorFinalDaProposta(p.itens, MESES_PADRAO_RECORRENCIA);
  return { v, final };
}

function Selo({ p, hoje }: { p: Linha; hoje: string }) {
  const sit = situacaoDaProposta(p.status, p.validade_ate, hoje);
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
        COR_STATUS_PROPOSTA[sit],
      )}
    >
      {ROTULO_SITUACAO[sit]}
    </span>
  );
}

function Tabela({ propostas, hoje }: { propostas: Linha[]; hoje: string }) {
  return (
    <Card className="gap-0 overflow-x-auto p-0">
      <table className="w-full min-w-[860px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-4 py-2 font-medium">Proposta</th>
            <th className="px-3 py-2 font-medium">Lead</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 text-right font-medium">Mensal</th>
            <th className="px-3 py-2 text-right font-medium">Único</th>
            <th className="px-3 py-2 text-right font-medium">Valor final</th>
            <th className="px-4 py-2 font-medium">Atualizada</th>
          </tr>
        </thead>
        <tbody>
          {propostas.map((p) => {
            const { v, final } = valorResumo(p);
            return (
              <tr
                key={p.id}
                className="border-b last:border-0 hover:bg-muted/40"
              >
                <td className="px-4 py-2.5">
                  <Link
                    href={`/propostas/${p.id}`}
                    className="font-semibold hover:underline"
                  >
                    {p.destinatario}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    #{p.numero} · {p.titulo}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {p.lead_id && p.lead ? (
                    <Link href={`/leads/${p.lead_id}`} className="underline">
                      {p.lead}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <Selo p={p} hoje={hoje} />
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {v.mensal > 0 ? dinheiro(v.mensal) : "—"}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {v.unico > 0 ? dinheiro(v.unico) : "—"}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                  {final ? dinheiro(final.total) : "—"}
                </td>
                <td className="px-4 py-2.5">
                  {dataBr(p.atualizado_em.slice(0, 10))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function Quadro({ propostas, hoje }: { propostas: Linha[]; hoje: string }) {
  const colunas = Object.keys(ROTULO_STATUS_PROPOSTA) as StatusProposta[];
  return (
    <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
      {colunas.map((st) => {
        const da = propostas.filter((p) => p.status === st);
        const total = da.reduce(
          (t, p) => t + (valorResumo(p).final?.total ?? 0),
          0,
        );
        return (
          <section
            key={st}
            aria-label={ROTULO_STATUS_PROPOSTA[st]}
            className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3"
          >
            <h2 className="text-sm font-bold">
              {ROTULO_STATUS_PROPOSTA[st]}{" "}
              <span className="font-normal text-muted-foreground">
                {da.length}
              </span>
              {da.length > 0 && (
                <span className="block text-xs font-normal tabular-nums text-muted-foreground">
                  {dinheiro(total)}
                </span>
              )}
            </h2>
            {da.map((p) => {
              const { v, final } = valorResumo(p);
              return (
                <Link key={p.id} href={`/propostas/${p.id}`}>
                  <Card className="gap-1 p-3 hover:border-primary/40">
                    <p className="text-sm font-semibold">{p.destinatario}</p>
                    <p className="text-xs text-muted-foreground">
                      #{p.numero} · {p.titulo}
                    </p>
                    {final && (
                      <p className="text-xs font-semibold tabular-nums">
                        {dinheiro(final.total)}
                      </p>
                    )}
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {v.mensal > 0 && <>{dinheiro(v.mensal)}/mês</>}
                      {v.mensal > 0 && v.unico > 0 && " + "}
                      {v.unico > 0 && <>{dinheiro(v.unico)} único</>}
                    </p>
                    {situacaoDaProposta(p.status, p.validade_ate, hoje) ===
                      "vencida" && (
                      <p className="text-xs font-medium text-amber-700">
                        Vencida
                      </p>
                    )}
                  </Card>
                </Link>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

/** Uma linha por proposta: cliente, título, serviços e status. O botão abre os detalhes. */
function Resumidas({ propostas, hoje }: { propostas: Linha[]; hoje: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {propostas.map((p) => {
        const { v, final } = valorResumo(p);
        const nomes = p.itens
          .filter((i) => i.incluido !== false)
          .map((i) => i.titulo);
        const parada = STATUS_EM_ABERTO.includes(p.status)
          ? diasParada(p.atualizado_em, hoje)
          : 0;
        return (
          <li key={p.id}>
            <details className="group rounded-xl border bg-card">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                <div className="min-w-0 flex-1 basis-64">
                  <p className="truncate font-semibold">{p.destinatario}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.titulo}
                  </p>
                </div>
                <div className="flex min-w-0 flex-[2] basis-72 flex-wrap gap-1">
                  {nomes.slice(0, 4).map((n, i) => (
                    <span
                      key={i}
                      className="max-w-44 truncate rounded-md bg-muted px-2 py-0.5 text-xs"
                      title={n}
                    >
                      {n}
                    </span>
                  ))}
                  {nomes.length > 4 && (
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      +{nomes.length - 4}
                    </span>
                  )}
                </div>
                <Selo p={p} hoje={hoje} />
              </summary>
              <div className="flex flex-col gap-3 border-t px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  #{p.numero}
                  {p.lead_id && p.lead && (
                    <>
                      {" · Lead: "}
                      <Link href={`/leads/${p.lead_id}`} className="underline">
                        {p.lead}
                      </Link>
                    </>
                  )}
                </p>
                <p className="text-sm tabular-nums">
                  {v.mensal > 0 && <>{dinheiro(v.mensal)}/mês</>}
                  {v.mensal > 0 && v.unico > 0 && " + "}
                  {v.unico > 0 && <>{dinheiro(v.unico)} único</>}
                  {v.mensal === 0 && v.unico === 0 && "Sem valor"}
                  {final && (
                    <strong> · valor final {dinheiro(final.total)}</strong>
                  )}
                  <span className="text-muted-foreground">
                    {" "}
                    · {p.itens.length} serviço{p.itens.length === 1 ? "" : "s"}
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
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
