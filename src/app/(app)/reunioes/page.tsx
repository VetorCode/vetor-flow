import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { temPermissao } from "@/lib/permissoes";
import {
  ROTULO_TIPO_REUNIAO,
  quandoReuniao,
  type TipoReuniao,
} from "@/lib/reunioes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import { BotoesReuniao } from "./botoes";
import { FormReuniao } from "./form-reuniao";

export const metadata: Metadata = { title: "Reuniões" };

export default function ReunioesPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Reuniões</h1>
        <p className="text-sm text-muted-foreground">
          Agenda do comercial, dos clientes e da equipe. Quem participa recebe
          aviso.
        </p>
      </header>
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
  duracao_min: number;
  link: string | null;
  local: string | null;
  pauta: string | null;
  serie_id: string | null;
  status: string;
};

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const { lead: leadInicial } = await searchParams;
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const comercial = temPermissao(ativo.cargo.permissoes, "propostas.editar");
  const supabase = await criarClienteServidor();
  const ag = ativo.agencia.id;

  const [{ data }, { data: cs }, { data: ms }, leadsRes] = await Promise.all([
    supabase
      .from("reunioes")
      .select(
        "id, tipo, titulo, lead_id, cliente_id, inicio, duracao_min, link, local, pauta, serie_id, status",
      )
      .eq("agencia_id", ag)
      .eq("status", "agendada")
      .is("excluido_em", null)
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
  const quem = (r: Linha) =>
    r.cliente_id
      ? clientes.find((c) => c.id === r.cliente_id)?.nome
      : leads.find((l) => l.id === r.lead_id)?.nome;
  const tipos: TipoReuniao[] = comercial
    ? ["comercial", "cliente", "interna"]
    : ["cliente", "interna"];

  return (
    <>
      <section className="flex flex-col gap-2" aria-label="Próximas reuniões">
        <h2 className="text-base font-bold">Próximas</h2>
        {reunioes.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma reunião marcada.
          </p>
        )}
        {reunioes.map((r) => (
          <Card key={r.id} className="gap-1 p-4">
            <p className="text-sm font-semibold">
              {quandoReuniao(r.inicio)} · {r.titulo}
            </p>
            <p className="text-xs text-muted-foreground">
              {ROTULO_TIPO_REUNIAO[r.tipo]}
              {quem(r) && ` · ${quem(r)}`} · {r.duracao_min} min
              {r.serie_id && " · em série"}
            </p>
            {r.link && (
              <a
                href={r.link}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-primary underline"
              >
                Entrar na chamada
              </a>
            )}
            {r.local && <p className="text-xs">Local: {r.local}</p>}
            {r.pauta && (
              <p className="whitespace-pre-line text-xs text-muted-foreground">
                {r.pauta}
              </p>
            )}
            {r.lead_id && (
              <Link
                href={`/leads/${r.lead_id}`}
                className="text-xs text-primary underline"
              >
                Abrir o lead
              </Link>
            )}
            <Link
              href={`/reunioes/${r.id}`}
              className="text-xs text-primary underline"
            >
              Ata e pendências
            </Link>
            <BotoesReuniao id={r.id} emSerie={r.serie_id != null} />
          </Card>
        ))}
      </section>
      <Card className="gap-3">
        <h2 className="text-base font-bold">Agendar reunião</h2>
        <FormReuniao
          tipos={tipos}
          leads={leads}
          clientes={clientes}
          membros={membros}
          leadInicial={leadInicial}
        />
      </Card>
    </>
  );
}
