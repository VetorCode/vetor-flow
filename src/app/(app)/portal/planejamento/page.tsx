import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { dataHoraBr } from "@/lib/arquivos";
import {
  COR_SITUACAO_PLANO,
  NIVEIS,
  SITUACAO_PLANO,
  rotuloDoPeriodo,
  type Nivel,
  type SituacaoPlano,
} from "@/lib/planejamento";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { DecidirPlanejamento } from "./formulario";

export const metadata: Metadata = { title: "Planejamento" };

export default function PlanejamentoDoClientePage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const supabase = await criarClienteServidor();
  // o banco só entrega os planos já enviados ao cliente
  const { data: planosBd } = await supabase
    .from("planejamentos_editoriais")
    .select(
      "id, cliente_id, nivel, inicio, titulo, diretriz, situacao, enviado_em, decidido_em, decidido_por_nome, comentario_cliente",
    )
    .order("inicio", { ascending: false });
  const planos = planosBd ?? [];
  const { data: acessos } = await supabase
    .from("acessos_cliente")
    .select("cliente_id, pode_aprovar")
    .eq("pessoa_id", pessoa.id)
    .is("excluido_em", null);
  const aprova = new Set(
    (acessos ?? []).filter((a) => a.pode_aprovar).map((a) => a.cliente_id),
  );
  const ids = planos.map((p) => p.id as string);
  const { data: temasBd } = ids.length
    ? await supabase
        .from("temas_editoriais")
        .select("planejamento_id, frente, nome, descricao, cor")
        .in("planejamento_id", ids)
        .order("frente")
        .order("ordem")
    : { data: [] };
  const temas = temasBd ?? [];

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Planejamento</h1>
        <p className="text-sm text-muted-foreground">
          A estratégia de comunicação que a equipe propõe. Aprove ou peça
          ajustes antes de a produção seguir.
        </p>
      </div>
      {planos.length === 0 && (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">
          Nenhum planejamento foi enviado para você ainda.
        </p>
      )}
      {planos.map((p) => {
        const doPlano = temas.filter((t) => t.planejamento_id === p.id);
        const frentes = [...new Set(doPlano.map((t) => t.frente as string))];
        const situacao = p.situacao as SituacaoPlano;
        return (
          <section
            key={p.id as string}
            className="rounded-xl border bg-card p-5"
          >
            <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                {NIVEIS[p.nivel as Nivel]}
              </span>
              <h2 className="text-base font-semibold">{p.titulo as string}</h2>
              <span className="text-sm text-muted-foreground first-letter:uppercase">
                {rotuloDoPeriodo(p.nivel as Nivel, p.inicio as string)}
              </span>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  COR_SITUACAO_PLANO[situacao],
                )}
              >
                {situacao === "enviado"
                  ? "Para aprovar"
                  : SITUACAO_PLANO[situacao]}
              </span>
            </header>
            {p.diretriz && (
              <p className="mt-3 text-sm whitespace-pre-line">
                {p.diretriz as string}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-3">
              {frentes.map((frente) => (
                <div key={frente}>
                  <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {frente}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {doPlano
                      .filter((t) => t.frente === frente)
                      .map((t, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: t.cor as string }}
                          />
                          <span>
                            <strong className="font-medium">
                              {t.nome as string}
                            </strong>
                            {t.descricao && (
                              <span className="text-muted-foreground">
                                {" "}
                                — {t.descricao as string}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            {situacao === "aprovado" && (
              <p className="mt-4 border-t pt-3 text-sm text-green-800">
                Aprovado por {(p.decidido_por_nome as string) ?? "você"} em{" "}
                {dataHoraBr(p.decidido_em as string)}.
              </p>
            )}
            {situacao === "enviado" &&
              (aprova.has(p.cliente_id as string) ? (
                <DecidirPlanejamento id={p.id as string} />
              ) : (
                <p className="mt-4 border-t pt-3 text-sm text-muted-foreground">
                  Quem aprova pela sua empresa vai decidir este planejamento.
                </p>
              ))}
          </section>
        );
      })}
    </div>
  );
}
