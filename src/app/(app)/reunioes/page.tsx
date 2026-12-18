import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { hojeIso } from "@/lib/pedidos";
import { temPermissao } from "@/lib/permissoes";
import {
  VISTAS,
  diaCurto,
  diaDaReuniao,
  diasDaVista,
  horaDaReuniao,
  nomeDoDia,
  nomeDoMes,
  somarDias,
  somarMeses,
  type TipoReuniao,
  type Vista,
} from "@/lib/reunioes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { NovaReuniao } from "./nova-reuniao";

export const metadata: Metadata = { title: "Reuniões" };

type Busca = { vista?: string; data?: string; lead?: string };

export default function ReunioesPage({
  searchParams,
}: {
  searchParams: Promise<Busca>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Linha = {
  id: string;
  tipo: TipoReuniao;
  titulo: string;
  lead_id: string | null;
  cliente_id: string | null;
  inicio: string;
  status: string;
};

const ROTULO_VISTA: Record<Vista, string> = {
  mes: "Mês",
  semana: "Semana",
  dia: "Dia",
};
const COR_TIPO: Record<TipoReuniao, string> = {
  comercial: "border-l-amber-500",
  cliente: "border-l-blue-500",
  interna: "border-l-slate-400",
};

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const hoje = hojeIso();
  const vista: Vista = (VISTAS as readonly string[]).includes(busca.vista ?? "")
    ? (busca.vista as Vista)
    : "mes";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(busca.data ?? "")
    ? (busca.data as string)
    : hoje;
  const comercial = temPermissao(ativo.cargo.permissoes, "propostas.editar");
  const supabase = await criarClienteServidor();
  const ag = ativo.agencia.id;

  const dias = diasDaVista(vista, dia);
  const de = `${dias[0]}T00:00:00-03:00`;
  const ate = `${somarDias(dias[dias.length - 1], 1)}T00:00:00-03:00`;
  const foco = await clienteEmFoco();

  const [{ data }, { data: cs }, { data: ms }, leadsRes] = await Promise.all([
    supabase
      .from("reunioes")
      .select("id, tipo, titulo, lead_id, cliente_id, inicio, status")
      .match(foco ? { cliente_id: foco } : {})
      .eq("agencia_id", ag)
      .neq("status", "cancelada")
      .is("excluido_em", null)
      .gte("inicio", de)
      .lt("inicio", ate)
      .order("inicio"),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ag)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("membros")
      .select("id, pessoa_id")
      .eq("agencia_id", ag)
      .eq("ativo", true)
      .is("excluido_em", null),
    comercial
      ? supabase
          .from("leads")
          .select("id, empresa")
          .eq("agencia_id", ag)
          .is("excluido_em", null)
          .not("etapa", "in", "(ganho,perdido)")
          .order("empresa")
      : Promise.resolve({ data: [] as { id: string; empresa: string }[] }),
  ]);
  const { data: ps } = await supabase
    .from("pessoas")
    .select("id, nome")
    .in(
      "id",
      (ms ?? []).map((m) => m.pessoa_id as string),
    );
  const membros = (ms ?? [])
    .map((m) => ({
      id: m.id as string,
      nome: (ps?.find((p) => p.id === m.pessoa_id)?.nome as string) ?? "—",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const clientes = (cs ?? []).map((c) => ({
    id: c.id as string,
    nome: c.nome as string,
  }));
  const leads = (leadsRes.data ?? []).map((l) => ({
    id: l.id as string,
    nome: l.empresa as string,
  }));
  const reunioes = (data ?? []) as unknown as Linha[];
  const porDia = new Map<string, Linha[]>();
  for (const r of reunioes) {
    const d = diaDaReuniao(r.inicio);
    porDia.set(d, [...(porDia.get(d) ?? []), r]);
  }
  const tipos: TipoReuniao[] = comercial
    ? ["comercial", "cliente", "interna"]
    : ["cliente", "interna"];

  const passo = vista === "mes" ? 0 : vista === "semana" ? 7 : 1;
  const anterior =
    vista === "mes"
      ? somarMeses(`${dia.slice(0, 7)}-01`, -1)
      : somarDias(dia, -passo);
  const proximo =
    vista === "mes"
      ? somarMeses(`${dia.slice(0, 7)}-01`, 1)
      : somarDias(dia, passo);
  const link = (v: Vista, d: string) => `/reunioes?vista=${v}&data=${d}`;
  const titulo =
    vista === "mes"
      ? nomeDoMes(dia)
      : vista === "dia"
        ? `${nomeDoDia(dia)}, ${diaCurto(dia)}`
        : `${diaCurto(dias[0])} a ${diaCurto(dias[6])}`;

  const Evento = ({ r, detalhe }: { r: Linha; detalhe?: boolean }) => (
    <Link
      href={`/reunioes/${r.id}`}
      className={cn(
        "block truncate rounded border-l-4 bg-card px-1.5 py-0.5 text-xs hover:bg-muted",
        COR_TIPO[r.tipo],
        r.status === "realizada" && "opacity-60",
      )}
      title={r.titulo}
    >
      <span className="font-semibold tabular-nums">
        {horaDaReuniao(r.inicio)}
      </span>{" "}
      {r.titulo}
      {detalhe && r.status === "realizada" && " ✓"}
    </Link>
  );

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Reuniões</h1>
          <p className="text-sm text-muted-foreground">
            Comercial, clientes e equipe. Quem participa recebe aviso.
          </p>
        </div>
        <NovaReuniao
          tipos={tipos}
          leads={leads}
          clientes={clientes}
          membros={membros}
          leadInicial={busca.lead}
          abrirAoCarregar={!!busca.lead}
        />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Link
            href={link(vista, anterior)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            aria-label="Anterior"
          >
            ←
          </Link>
          <Link
            href={link(vista, hoje)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Hoje
          </Link>
          <Link
            href={link(vista, proximo)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
            aria-label="Próximo"
          >
            →
          </Link>
          <h2 className="ml-2 text-base font-bold capitalize">{titulo}</h2>
        </div>
        <div className="flex gap-1" role="group" aria-label="Visão">
          {VISTAS.map((v) => (
            <Link
              key={v}
              href={link(v, dia)}
              aria-current={v === vista ? "page" : undefined}
              className={buttonVariants({
                variant: v === vista ? "default" : "outline",
                size: "sm",
              })}
            >
              {ROTULO_VISTA[v]}
            </Link>
          ))}
        </div>
      </div>

      {vista === "dia" ? (
        <div className="flex flex-col gap-2">
          {(porDia.get(dia) ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma reunião neste dia.
            </p>
          )}
          {(porDia.get(dia) ?? []).map((r) => (
            <Evento key={r.id} r={r} detalhe />
          ))}
        </div>
      ) : (
        <div
          className={cn(
            "grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border",
          )}
        >
          {dias.slice(0, 7).map((d) => (
            <div
              key={d}
              className="bg-muted/60 px-2 py-1 text-center text-xs font-semibold capitalize"
            >
              {nomeDoDia(d).slice(0, 3)}
            </div>
          ))}
          {dias.map((d) => {
            const doDia = porDia.get(d) ?? [];
            const foraDoMes =
              vista === "mes" && d.slice(0, 7) !== dia.slice(0, 7);
            return (
              <div
                key={d}
                className={cn(
                  "flex flex-col gap-1 bg-card p-1.5",
                  vista === "semana" ? "min-h-48" : "min-h-24",
                  foraDoMes && "bg-muted/30 text-muted-foreground",
                )}
              >
                <Link
                  href={link("dia", d)}
                  className={cn(
                    "w-fit rounded px-1 text-xs tabular-nums hover:underline",
                    d === hoje &&
                      "bg-primary font-bold text-primary-foreground",
                  )}
                >
                  {Number(d.slice(8, 10))}
                </Link>
                {(vista === "mes" ? doDia.slice(0, 3) : doDia).map((r) => (
                  <Evento key={r.id} r={r} />
                ))}
                {vista === "mes" && doDia.length > 3 && (
                  <Link
                    href={link("dia", d)}
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    +{doDia.length - 3} mais
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Faixa laranja: comercial · azul: com cliente · cinza: interna ·
        esmaecida com ✓: já realizada.
      </p>
    </>
  );
}
