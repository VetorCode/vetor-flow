import { PreviaComoPostado } from "@/components/previa-como-postado";
import { PreviaDestacada } from "@/components/previa-destacada";
import { LegendaDoPost } from "@/components/legenda-do-post";
import { midiasDaVersao } from "@/lib/previa";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Marca, MarcaDaAgencia } from "@/components/marca";
import { dataBr } from "@/lib/contratos";
import { logoDaAgencia } from "@/lib/marca-agencia";
import {
  assinarArquivosDoLink,
  lerLink,
  type VersaoDoLink,
} from "@/lib/link-aprovacao";
import { FormularioDeAprovacao } from "./formulario";

export const metadata: Metadata = {
  title: "Aprovação",
  robots: { index: false, follow: false },
};

const ESTADO: Record<VersaoDoLink["estado"], string> = {
  enviada: "Aguardando sua decisão",
  aprovada: "Aprovada",
  ajuste: "Ajuste pedido",
};

/** Página pública (sem login): quem tem o link aprova ou pede ajuste da peça. */
export default function AprovarPage({ params }: PageProps<"/aprovar/[token]">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-5 py-8">
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}

async function Conteudo({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dados = await lerLink(token);
  if (!dados)
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <Marca largura={160} />
        <h1 className="text-xl font-bold tracking-tight">
          Este link não está mais disponível
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Ele pode ter expirado ou sido cancelado. Peça um link novo para a
          agência.
        </p>
      </div>
    );

  const [urls, logo] = await Promise.all([
    assinarArquivosDoLink(
      dados.versoes.flatMap((v) => [
        v.caminho,
        ...(v.arquivos ?? []).map((a) => a.caminho),
      ]),
    ),
    logoDaAgencia(dados.agencia_id),
  ]);
  const atual =
    dados.versoes.find((v) => v.estado === "enviada") ?? dados.versoes[0];
  const anteriores = dados.versoes.filter((v) => v.id !== atual?.id);

  return (
    <>
      <header className="flex flex-col gap-1">
        <MarcaDaAgencia
          nome={dados.agencia}
          logo={logo}
          altura={44}
          className="mb-2 self-start"
        />
        <h1 className="text-2xl font-bold tracking-tight">
          {dados.peca.titulo}
        </h1>
        <p className="text-sm text-muted-foreground">
          {dados.cliente} · Pedido #{dados.pedido.numero}
          {dados.peca.plataforma ? ` · ${dados.peca.plataforma}` : ""}
          {dados.peca.data_publicacao
            ? ` · publicação em ${dataBr(dados.peca.data_publicacao)}`
            : ""}
        </p>
      </header>

      {atual ? (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Versão {atual.numero}</h2>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
              {ESTADO[atual.estado]}
            </span>
          </div>
          <Previa versao={atual} url={urls.get(atual.caminho)} />
          {(atual.arquivos ?? []).map((a) => (
            <Previa
              key={a.id}
              versao={{ ...atual, nome: a.nome, tipo_mime: a.tipo_mime }}
              url={urls.get(a.caminho)}
            />
          ))}
          {atual.estado === "enviada" && dados.peca.plataforma && (
            <LegendaDoPost legenda={dados.peca.legenda} />
          )}
          {atual.estado === "enviada" &&
            dados.peca.plataforma &&
            midiasDaVersao(
              atual,
              (atual.arquivos ?? []).map((a, n) => ({
                ...a,
                versao_id: atual.id,
                ordem: n,
              })),
              urls,
            ).length > 0 && (
              <PreviaDestacada>
                <div>
                  <PreviaComoPostado
                    perfil={dados.cliente}
                    plataforma={dados.peca.plataforma}
                    legenda={dados.peca.legenda}
                    midias={midiasDaVersao(
                      atual,
                      (atual.arquivos ?? []).map((a, n) => ({
                        ...a,
                        versao_id: atual.id,
                        ordem: n,
                      })),
                      urls,
                    )}
                  />
                </div>
              </PreviaDestacada>
            )}
          {atual.observacao && (
            <p className="rounded-md bg-muted px-3 py-2 text-sm">
              {atual.observacao}
            </p>
          )}
          {atual.estado !== "enviada" && (
            <p className="text-sm text-muted-foreground">
              {atual.estado === "aprovada" ? "Aprovada" : "Ajuste pedido"}
              {atual.decidida_por_nome ? ` por ${atual.decidida_por_nome}` : ""}
              {atual.decidida_em
                ? ` em ${dataBr(atual.decidida_em.slice(0, 10))}`
                : ""}
              .
              {atual.comentario_decisao ? ` “${atual.comentario_decisao}”` : ""}
            </p>
          )}
          {dados.pode_decidir && atual.estado === "enviada" && (
            <>
              {dados.peca.rodadas_limite != null && (
                <p className="text-xs text-muted-foreground">
                  Rodadas de ajuste usadas: {dados.peca.rodadas_usadas} de{" "}
                  {dados.peca.rodadas_limite} incluídas no contrato.
                </p>
              )}
              <FormularioDeAprovacao token={token} versaoId={atual.id} />
            </>
          )}
        </section>
      ) : (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          Ainda não há versão para aprovar nesta peça.
        </p>
      )}

      {anteriores.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Versões anteriores</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {anteriores.map((v) => (
              <li key={v.id} className="rounded-md border bg-card px-3 py-2">
                <span className="font-medium">Versão {v.numero}</span> ·{" "}
                {ESTADO[v.estado]}
                {v.comentario_decisao ? ` · “${v.comentario_decisao}”` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Previa({ versao, url }: { versao: VersaoDoLink; url?: string }) {
  const mime = versao.tipo_mime ?? "";
  if (!url)
    return (
      <p className="rounded-md bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
        {versao.nome}
      </p>
    );
  if (mime.startsWith("image/"))
    return (
      // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
      <img
        src={url}
        alt={versao.nome}
        className="max-h-[70dvh] w-full rounded-md border object-contain"
      />
    );
  if (mime.startsWith("video/"))
    return (
      <video
        src={url}
        controls
        playsInline
        className="max-h-[70dvh] w-full rounded-md border"
      />
    );
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="rounded-md border px-3 py-6 text-center text-sm font-semibold text-primary hover:bg-muted"
    >
      Abrir {versao.nome}
    </a>
  );
}
