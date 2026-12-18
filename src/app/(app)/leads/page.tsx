import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ETAPAS_LEAD,
  ORIGENS_LEAD,
  type EtapaLead,
  ROTULO_ETAPA_LEAD,
  ROTULO_ORIGEM_LEAD,
  acaoVencida,
  type OrigemLead,
} from "@/lib/leads";
import { hojeIso } from "@/lib/pedidos";
import {
  COLUNAS_LEAD,
  carregarResponsaveis,
  carregarValoresDosLeads,
  valorDoLead,
  type ValoresDosLeads,
  exigirAcessoComercial,
  type LeadLinha,
} from "./dados";

export const metadata: Metadata = { title: "Leads" };

const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";

type Filtros = {
  visao: "lista" | "quadro";
  q: string;
  etapa: string;
  origem: string;
  resp: string;
};

export default function LeadsPage({ searchParams }: PageProps<"/leads">) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Leads</h1>
          <p className="text-sm text-muted-foreground">
            O funil do comercial: da prospecção até virar cliente.
          </p>
        </div>
        <Link href="/leads/novo" className={buttonVariants()}>
          <Plus className="size-4" /> Novo lead
        </Link>
      </header>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function um(v: string | string[] | undefined) {
  return (typeof v === "string" ? v : "").trim().slice(0, 80);
}

function semAcento(t: string) {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const f: Filtros = {
    visao: um(sp.visao) === "quadro" ? "quadro" : "lista",
    q: um(sp.q),
    etapa: um(sp.etapa),
    origem: um(sp.origem),
    resp: um(sp.resp),
  };
  const { ativo, supabase } = await exigirAcessoComercial();
  const [{ data }, responsaveis, valores] = await Promise.all([
    supabase
      .from("leads")
      .select(COLUNAS_LEAD)
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .order("proxima_acao_em", { nullsFirst: false })
      .order("empresa"),
    carregarResponsaveis(supabase, ativo.agencia.id),
    carregarValoresDosLeads(supabase, ativo.agencia.id),
  ]);
  const todos = (data ?? []) as unknown as LeadLinha[];
  const hoje = hojeIso();
  const nome = (id: string | null) =>
    responsaveis.find((r) => r.id === id)?.nome;

  const busca = semAcento(f.q);
  const leads = todos.filter((l) => {
    if (f.etapa && l.etapa !== f.etapa) return false;
    if (f.origem && l.origem !== f.origem) return false;
    if (
      f.resp === "-" ? l.responsavel_id : f.resp && l.responsavel_id !== f.resp
    )
      return false;
    if (busca) {
      const texto = semAcento(
        [l.empresa, l.contato_nome, l.contato_email, l.contato_telefone]
          .filter(Boolean)
          .join(" "),
      );
      if (!texto.includes(busca)) return false;
    }
    return true;
  });
  const abertos = leads.filter((l) => !["ganho", "perdido"].includes(l.etapa));
  const emAberto = abertos.reduce(
    (t, l) => t + (valorDoLead(l, valores) ?? 0),
    0,
  );
  const vencidas = abertos.filter((l) =>
    acaoVencida(l.proxima_acao_em, hoje),
  ).length;
  const filtrando = !!(f.q || f.etapa || f.origem || f.resp);
  const hrefVisao = (v: string) => {
    const p = new URLSearchParams();
    for (const [k, val] of Object.entries(f))
      if (k !== "visao" && val) p.set(k, val);
    p.set("visao", v);
    return `/leads?${p.toString()}`;
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="gap-0 p-4">
          <p className="text-2xl font-bold tabular-nums">{abertos.length}</p>
          <p className="text-xs text-muted-foreground">
            {abertos.length === 1 ? "lead em aberto" : "leads em aberto"}
          </p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-2xl font-bold tabular-nums">
            {dinheiro(emAberto)}
          </p>
          <p className="text-xs text-muted-foreground">estimados em aberto</p>
        </Card>
        <Card className="gap-0 p-4">
          <p
            className={`text-2xl font-bold tabular-nums ${vencidas ? "text-destructive" : ""}`}
          >
            {vencidas}
          </p>
          <p className="text-xs text-muted-foreground">
            com próxima ação vencida
          </p>
        </Card>
      </div>

      <form
        method="get"
        action="/leads"
        className="flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="visao" value={f.visao} />
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
          Buscar
          <Input
            name="q"
            defaultValue={f.q}
            placeholder="Empresa, contato, telefone ou e-mail"
            maxLength={80}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Etapa
          <select name="etapa" defaultValue={f.etapa} className={seletor}>
            <option value="">Todas</option>
            {ETAPAS_LEAD.map((e) => (
              <option key={e} value={e}>
                {ROTULO_ETAPA_LEAD[e]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Origem
          <select name="origem" defaultValue={f.origem} className={seletor}>
            <option value="">Todas</option>
            {ORIGENS_LEAD.map((o) => (
              <option key={o} value={o}>
                {ROTULO_ORIGEM_LEAD[o]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Responsável
          <select name="resp" defaultValue={f.resp} className={seletor}>
            <option value="">Todos</option>
            <option value="-">Sem responsável</option>
            {responsaveis.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className={buttonVariants({ variant: "outline" })}
        >
          Filtrar
        </button>
        {filtrando && (
          <Link
            href={`/leads?visao=${f.visao}`}
            className="pb-2 text-sm text-muted-foreground underline"
          >
            Limpar
          </Link>
        )}
      </form>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {leads.length} {leads.length === 1 ? "lead" : "leads"}
          {filtrando && ` de ${todos.length}`}
        </p>
        <nav
          aria-label="Forma de ver"
          className="inline-flex rounded-md border border-input p-0.5 text-sm"
        >
          {(["lista", "quadro"] as const).map((v) => (
            <Link
              key={v}
              href={hrefVisao(v)}
              aria-current={f.visao === v ? "page" : undefined}
              className={`rounded px-3 py-1 ${f.visao === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {v === "lista" ? "Lista" : "Quadro"}
            </Link>
          ))}
        </nav>
      </div>

      {todos.length === 0 ? (
        <Card className="items-center gap-3 p-10 text-center">
          <p className="font-semibold">Nenhum lead ainda</p>
          <p className="text-sm text-muted-foreground">
            Cadastre o primeiro para começar o funil.
          </p>
          <Link href="/leads/novo" className={buttonVariants()}>
            <Plus className="size-4" /> Novo lead
          </Link>
        </Card>
      ) : leads.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Nenhum lead com esses filtros.
        </Card>
      ) : f.visao === "lista" ? (
        <Lista leads={leads} nome={nome} hoje={hoje} valores={valores} />
      ) : (
        <Quadro leads={leads} nome={nome} hoje={hoje} valores={valores} />
      )}
    </>
  );
}

const CORES_ETAPA: Record<EtapaLead, string> = {
  prospeccao: "bg-muted text-foreground",
  qualificacao: "bg-sky-100 text-sky-900",
  reuniao: "bg-violet-100 text-violet-900",
  proposta: "bg-amber-100 text-amber-900",
  ganho: "bg-emerald-100 text-emerald-900",
  perdido: "bg-rose-100 text-rose-900",
};

type Visao = {
  leads: LeadLinha[];
  nome: (id: string | null) => string | undefined;
  hoje: string;
  valores: ValoresDosLeads;
};

function Lista({ leads, nome, hoje, valores }: Visao) {
  return (
    <Card className="gap-0 overflow-x-auto p-0">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-4 py-2 font-medium">Empresa</th>
            <th className="px-3 py-2 font-medium">Contato</th>
            <th className="px-3 py-2 font-medium">Etapa</th>
            <th className="px-3 py-2 font-medium">Origem</th>
            <th className="px-3 py-2 font-medium">Responsável</th>
            <th className="px-3 py-2 text-right font-medium">Valor</th>
            <th className="px-4 py-2 font-medium">Próxima ação</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((l) => (
            <tr key={l.id} className="border-b last:border-0 hover:bg-muted/40">
              <td className="px-4 py-2.5 font-semibold">
                <Link href={`/leads/${l.id}`} className="hover:underline">
                  {l.empresa}
                </Link>
              </td>
              <td className="px-3 py-2.5">
                {l.contato_nome ?? "—"}
                {l.contato_telefone && (
                  <span className="block text-xs text-muted-foreground">
                    {l.contato_telefone}
                  </span>
                )}
              </td>
              <td className="px-3 py-2.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${CORES_ETAPA[l.etapa as EtapaLead]}`}
                >
                  {ROTULO_ETAPA_LEAD[l.etapa as EtapaLead]}
                </span>
              </td>
              <td className="px-3 py-2.5">
                {ROTULO_ORIGEM_LEAD[l.origem as OrigemLead]}
              </td>
              <td className="px-3 py-2.5">{nome(l.responsavel_id) ?? "—"}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {valorDoLead(l, valores) != null
                  ? dinheiro(valorDoLead(l, valores) as number)
                  : "—"}
              </td>
              <td className="px-4 py-2.5">
                {l.proxima_acao ? (
                  <span
                    className={
                      acaoVencida(l.proxima_acao_em, hoje)
                        ? "font-medium text-destructive"
                        : ""
                    }
                  >
                    {l.proxima_acao}
                    {l.proxima_acao_em && (
                      <span className="block text-xs">
                        {dataBr(l.proxima_acao_em)}
                      </span>
                    )}
                  </span>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Quadro({ leads, nome, hoje, valores }: Visao) {
  return (
    <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
      {ETAPAS_LEAD.map((e) => {
        const da = leads.filter((l) => l.etapa === e);
        return (
          <section
            key={e}
            aria-label={ROTULO_ETAPA_LEAD[e]}
            className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3"
          >
            <h2 className="text-sm font-bold">
              {ROTULO_ETAPA_LEAD[e]}{" "}
              <span className="font-normal text-muted-foreground">
                {da.length}
              </span>
            </h2>
            {da.map((l) => (
              <Link key={l.id} href={`/leads/${l.id}`}>
                <Card className="gap-1 p-3 hover:border-primary/40">
                  <p className="text-sm font-semibold">{l.empresa}</p>
                  <p className="text-xs text-muted-foreground">
                    {ROTULO_ORIGEM_LEAD[l.origem as OrigemLead]}
                    {nome(l.responsavel_id) && ` · ${nome(l.responsavel_id)}`}
                  </p>
                  {valorDoLead(l, valores) != null && (
                    <p className="text-xs tabular-nums">
                      {dinheiro(valorDoLead(l, valores) as number)}
                    </p>
                  )}
                  {l.proxima_acao && (
                    <p
                      className={`text-xs ${acaoVencida(l.proxima_acao_em, hoje) ? "font-medium text-destructive" : "text-muted-foreground"}`}
                    >
                      {l.proxima_acao}
                      {l.proxima_acao_em && ` · ${dataBr(l.proxima_acao_em)}`}
                    </p>
                  )}
                  {l.motivo_perda && (
                    <p className="text-xs text-muted-foreground">
                      Motivo: {l.motivo_perda}
                    </p>
                  )}
                </Card>
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}
