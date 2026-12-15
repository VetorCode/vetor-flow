import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { dataBr } from "@/lib/contratos";
import { temPermissao } from "@/lib/permissoes";
import {
  ROTULO_TIPO_REUNIAO,
  quandoReuniao,
  type TipoReuniao,
} from "@/lib/reunioes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AcoesPendencia, FormAta, FormPendencia } from "../ata";
import { BotoesReuniao } from "../botoes";
import { BotoesIa } from "../botoes-ia";

export const metadata: Metadata = { title: "Ata da reunião" };

const ROTULO_SITUACAO: Record<string, string> = {
  sugerida: "Aguardando o responsável",
  aceita: "Aceita",
  recusada: "Recusada",
  concluida: "Concluída",
};

const ROTULO_IA: Record<string, string> = {
  desligada: "A IA não participa desta reunião.",
  agendada: "A IA vai entrar na chamada no horário e fazer a ata.",
  gravando: "A IA está na chamada, gravando.",
  processando: "A chamada acabou. A IA está montando a ata.",
  pronta: "Ata feita pela IA. Confira e ajuste se precisar.",
  erro: "A IA não conseguiu",
};

export default function ReuniaoPage({ params }: PageProps<"/reunioes/[id]">) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const supabase = await criarClienteServidor();
  const ag = ativo.agencia.id;
  const { data: r } = await supabase
    .from("reunioes")
    .select(
      "id, tipo, titulo, lead_id, cliente_id, inicio, duracao_min, link, local, pauta, status, ata, decisoes, criado_por, serie_id, ia_participa, ia_situacao, ia_erro, ia_bot_id",
    )
    .eq("id", id)
    .eq("agencia_id", ag)
    .is("excluido_em", null)
    .maybeSingle();
  if (!r) notFound();

  const [{ data: ps }, { data: ms }, { data: cli }] = await Promise.all([
    supabase
      .from("reuniao_pendencias")
      .select(
        "id, descricao, responsavel_id, prazo, situacao, motivo_recusa, criado_por",
      )
      .eq("reuniao_id", id)
      .eq("agencia_id", ag)
      .is("excluido_em", null)
      .order("criado_em"),
    supabase
      .from("membros")
      .select("id, pessoa_id")
      .eq("agencia_id", ag)
      .eq("ativo", true)
      .is("excluido_em", null),
    r.cliente_id
      ? supabase
          .from("clientes")
          .select("nome")
          .eq("id", r.cliente_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome")
    .in(
      "id",
      (ms ?? []).map((m) => m.pessoa_id as string),
    );
  const nomes = new Map(
    (ms ?? []).map((m) => [
      m.id as string,
      (pessoas?.find((p) => p.id === m.pessoa_id)?.nome as string) ?? "—",
    ]),
  );
  const meuMembro = (ms ?? []).find((m) => m.pessoa_id === pessoa.id)?.id;
  const membros = [...nomes.entries()]
    .map(([mid, nome]) => ({ id: mid, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const pode =
    r.status !== "cancelada" &&
    (r.criado_por === pessoa.id ||
      temPermissao(ativo.cargo.permissoes, "configuracoes.editar") ||
      (r.tipo === "comercial" &&
        temPermissao(ativo.cargo.permissoes, "propostas.editar")) ||
      (await souParticipante(supabase, id, meuMembro)));

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/reunioes"
        className="w-fit text-sm text-muted-foreground hover:text-foreground"
      >
        ← Reuniões
      </Link>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">{r.titulo}</h1>
        <p className="text-sm text-muted-foreground">
          {quandoReuniao(r.inicio)} ·{" "}
          {ROTULO_TIPO_REUNIAO[r.tipo as TipoReuniao]}
          {cli?.nome && ` · ${cli.nome}`} · {r.status}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {r.duracao_min} min
          {r.local && ` · ${r.local}`}
        </p>
        {r.link && (
          <a
            href={r.link}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-primary underline"
          >
            Entrar na chamada
          </a>
        )}
        {r.lead_id && (
          <p>
            <Link
              href={`/leads/${r.lead_id}`}
              className="text-sm text-primary underline"
            >
              Abrir o lead
            </Link>
          </p>
        )}
        {pode && r.status === "agendada" && (
          <div className="mt-2">
            <BotoesReuniao id={r.id} emSerie={r.serie_id != null} />
          </div>
        )}
        {r.pauta && (
          <p className="mt-2 whitespace-pre-line text-sm">{r.pauta}</p>
        )}
      </header>
      {(r.link || r.ia_participa) && (
        <Card className="gap-2">
          <h2 className="text-base font-bold">IA na reunião</h2>
          <p className="text-sm text-muted-foreground">
            {ROTULO_IA[r.ia_situacao as string] ?? ""}
            {r.ia_erro && `: ${r.ia_erro}`}
          </p>
          {pode && (
            <BotoesIa
              id={r.id}
              situacao={r.ia_situacao as string}
              agendada={r.status === "agendada"}
              temBot={!!r.ia_bot_id}
            />
          )}
        </Card>
      )}
      <Card className="gap-3">
        <h2 className="text-base font-bold">Ata</h2>
        <FormAta
          id={r.id}
          ata={r.ata ?? ""}
          decisoes={r.decisoes ?? ""}
          pode={pode}
        />
        {r.cliente_id && (
          <p className="text-xs text-muted-foreground">
            A ata fica guardada na ficha do cliente, na aba Reuniões.
          </p>
        )}
      </Card>
      <Card className="gap-3">
        <h2 className="text-base font-bold">Pendências</h2>
        <p className="text-sm text-muted-foreground">
          Cada pendência só vale depois que o responsável aceita.
        </p>
        {(ps ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma pendência.</p>
        )}
        {(ps ?? []).map((p) => (
          <div key={p.id} className="flex flex-col gap-1 border-t pt-3">
            <p className="text-sm font-medium">{p.descricao}</p>
            <p className="text-xs text-muted-foreground">
              {nomes.get(p.responsavel_id as string) ?? "—"}
              {p.prazo && ` · até ${dataBr(p.prazo as string)}`} ·{" "}
              {ROTULO_SITUACAO[p.situacao as string]}
              {p.motivo_recusa && ` (${p.motivo_recusa})`}
            </p>
            <AcoesPendencia
              id={p.id as string}
              situacao={p.situacao as string}
              souResponsavel={p.responsavel_id === meuMembro}
              podeRemover={pode}
            />
          </div>
        ))}
        {pode && (
          <div className="border-t pt-3">
            <FormPendencia id={r.id} membros={membros} />
          </div>
        )}
      </Card>
    </div>
  );
}

async function souParticipante(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  reuniao: string,
  membro: string | undefined,
) {
  if (!membro) return false;
  const { data } = await supabase
    .from("reuniao_participantes")
    .select("id")
    .eq("reuniao_id", reuniao)
    .eq("membro_id", membro)
    .maybeSingle();
  return !!data;
}
