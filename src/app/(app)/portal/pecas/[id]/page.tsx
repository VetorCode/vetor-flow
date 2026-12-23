import { PreviaComoPostado } from "@/components/previa-como-postado";
import { PreviaDestacada } from "@/components/previa-destacada";
import { LegendaDoPost } from "@/components/legenda-do-post";
import { tipoPublica, type TipoPeca } from "@/lib/tipos-peca";
import { midiasDaVersao } from "@/lib/previa";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Download } from "lucide-react";
import { PASSOS_DO_CLIENTE, etapasDoCliente } from "@/lib/etapas";
import {
  PaginasDaVersao,
  type ArquivoExtra,
} from "../../../pedidos/paginas-da-versao";
import { tipoDeArquivo } from "@/lib/arquivos";
import {
  assinarCaminhos,
  assinarParaBaixar,
} from "@/lib/supabase/urls-arquivos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataBr } from "@/lib/contratos";
import { COR_STATUS_PECA, STATUS_PECA, type StatusPeca } from "@/lib/pedidos";
import {
  COR_ESTADO_VERSAO,
  ESTADO_VERSAO,
  tamanhoLegivel,
  textoRodadas,
  type EstadoVersao,
} from "@/lib/versoes";
import { cn } from "@/lib/utils";
import { DecidirVersao } from "../../../pedidos/decidir-versao";

export const metadata: Metadata = { title: "Peça" };

type Versao = {
  id: string;
  numero: number;
  nome: string;
  tamanho: number | null;
  observacao: string | null;
  estado: EstadoVersao;
  comentario_decisao: string | null;
  decidida_pela_equipe: boolean;
  criado_em: string;
  caminho: string;
  tipo_mime: string | null;
};

/** Peça no portal: versões enviadas ao cliente, com aprovação ou pedido de ajuste. */
export default async function PecaDoPortal({
  params,
}: PageProps<"/portal/pecas/[id]">) {
  const { id } = await params;
  const { ativo, pessoa } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();

  const supabase = await criarClienteServidor();
  const { data: peca } = await supabase
    .from("pecas")
    .select(
      "id, pedido_id, cliente_id, titulo, plataforma, legenda, data_publicacao, status, rodadas_ajuste_usadas, tipo",
    )
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!peca) notFound();

  const [
    { data: pedido },
    { data: versoesBd },
    { data: acesso },
    { data: cliente },
  ] = await Promise.all([
    supabase
      .from("pedidos")
      .select("id, numero, titulo, objetivo")
      .eq("id", peca.pedido_id)
      .maybeSingle(),
    supabase
      .from("versoes")
      .select(
        "id, numero, nome, tamanho, observacao, estado, comentario_decisao, decidida_pela_equipe, criado_em, caminho, tipo_mime",
      )
      .eq("peca_id", id)
      .is("excluido_em", null)
      .order("numero", { ascending: false }),
    supabase
      .from("acessos_cliente")
      .select("pode_aprovar, pode_comentar")
      .eq("cliente_id", peca.cliente_id)
      .is("excluido_em", null)
      .maybeSingle(),
    supabase
      .from("clientes")
      .select("nome, rodadas_ajuste")
      .eq("id", peca.cliente_id)
      .maybeSingle(),
  ]);
  const versoes = (versoesBd ?? []) as Versao[];
  const { data: extrasBd } = versoes.length
    ? await supabase
        .from("versao_arquivos")
        .select("id, versao_id, ordem, nome, caminho, tamanho, tipo_mime")
        .in(
          "versao_id",
          versoes.map((v) => v.id),
        )
        .is("excluido_em", null)
        .order("ordem")
    : { data: [] };
  const extras = (extrasBd ?? []) as ArquivoExtra[];
  const urls = await assinarCaminhos([
    ...versoes
      .filter((v) => tipoDeArquivo(v.tipo_mime, v.nome) !== "outro")
      .map((v) => v.caminho),
    ...extras
      .filter((e) => tipoDeArquivo(e.tipo_mime, e.nome) !== "outro")
      .map((e) => e.caminho),
  ]);
  // arquivos das versões aprovadas: o cliente pode baixar (com o nome original)
  const baixaveis = versoes
    .filter((v) => v.estado === "aprovada")
    .flatMap((v) => [
      { caminho: v.caminho, nome: v.nome },
      ...extras
        .filter((e) => e.versao_id === v.id)
        .map((e) => ({ caminho: e.caminho, nome: e.nome })),
    ]);
  const links = await assinarParaBaixar(baixaveis);
  const ehSocial = tipoPublica((peca.tipo as TipoPeca) ?? "social");
  const { data: anotacoesBd } = versoes.length
    ? await supabase
        .from("anotacoes")
        .select(
          "id, versao_id, arquivo_id, x, y, texto, origem, criado_em, criado_por, resolvida_em",
        )
        .in(
          "versao_id",
          versoes.map((v) => v.id),
        )
        .is("excluido_em", null)
        .order("criado_em")
    : { data: [] };
  const anotacoesDe = (versaoId: string) =>
    (anotacoesBd ?? [])
      .filter((a) => a.versao_id === versaoId)
      .map((a) => ({
        arquivo_id: (a.arquivo_id as string | null) ?? null,
        id: a.id as string,
        x: Number(a.x),
        y: Number(a.y),
        texto: a.texto as string,
        origem: a.origem as "equipe" | "cliente",
        criado_em: a.criado_em as string,
        resolvida: a.resolvida_em !== null,
        autor:
          a.criado_por === pessoa.id
            ? "Você"
            : a.origem === "equipe"
              ? "Agência"
              : "Cliente",
        podeRemover: a.criado_por === pessoa.id,
      }));
  const podeComentar = acesso?.pode_comentar !== false;
  const podeAprovar = acesso?.pode_aprovar === true;
  const rodadas = textoRodadas(
    peca.rodadas_ajuste_usadas as number,
    (cliente?.rodadas_ajuste as number | undefined) ?? 2,
  );
  const status = peca.status as StatusPeca;
  const andamento = etapasDoCliente(status);

  return (
    <>
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Início
      </Link>

      <header className="-mt-2 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            {peca.titulo}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[
              pedido && `Pedido #${pedido.numero} · ${pedido.titulo}`,
              peca.plataforma,
              peca.data_publicacao &&
                `publica em ${dataBr(peca.data_publicacao as string)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {rodadas && (
            <p className="mt-1 text-xs text-muted-foreground">{rodadas}</p>
          )}
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-medium",
            COR_STATUS_PECA[status],
          )}
        >
          {STATUS_PECA[status]}
        </span>
      </header>

      {andamento.atual !== null && (
        <section
          aria-label="Andamento da peça"
          className="rounded-xl border bg-card px-5 py-4"
        >
          <ol className="flex gap-2 overflow-x-auto">
            {PASSOS_DO_CLIENTE.map((passo, i) => {
              const feito =
                i < (andamento.atual ?? 0) ||
                (andamento.atual === 4 && i === 4);
              const agora = i === andamento.atual && andamento.atual !== 4;
              return (
                <li
                  key={passo}
                  aria-current={agora ? "step" : undefined}
                  className={cn(
                    "flex min-w-[7rem] flex-1 flex-col gap-0.5 rounded-lg border px-3 py-2 text-sm",
                    feito && "border-green-200 bg-green-50 text-green-900",
                    agora &&
                      "border-amber-300 bg-amber-50 text-amber-900 ring-1 ring-amber-300",
                    !feito && !agora && "bg-muted/40 text-muted-foreground",
                  )}
                >
                  <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wide uppercase">
                    {feito ? <Check className="size-3" /> : i + 1}
                    {agora && (
                      <span className="ml-auto rounded bg-amber-400 px-1 text-[9px] text-amber-950">
                        AGORA
                      </span>
                    )}
                  </span>
                  <span className="font-medium">{passo}</span>
                </li>
              );
            })}
          </ol>
          {andamento.nota && (
            <p className="mt-3 text-sm text-muted-foreground">
              {andamento.nota}
            </p>
          )}
        </section>
      )}

      {versoes.length === 0 ? (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">
          Ainda não há versão para você ver.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {versoes.map((v) => (
            <li
              key={v.id}
              className="rounded-xl border bg-card px-5 py-4 text-sm"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-base font-semibold">V{v.numero}</span>
                <span className="min-w-0 truncate font-medium">{v.nome}</span>
                <span className="text-xs text-muted-foreground">
                  {[tamanhoLegivel(v.tamanho), dataBr(v.criado_em.slice(0, 10))]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span
                  className={cn(
                    "ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium",
                    COR_ESTADO_VERSAO[v.estado],
                  )}
                >
                  {v.estado === "enviada"
                    ? "Aguardando você"
                    : ESTADO_VERSAO[v.estado]}
                </span>
              </div>
              <div className="mt-3">
                <PaginasDaVersao
                  versao={v}
                  extras={extras}
                  urls={urls}
                  pedidoId={peca.pedido_id as string}
                  anotacoes={anotacoesDe(v.id)}
                  anotavel={v.estado === "enviada"}
                  podeComentar={podeComentar}
                  podeResolver={false}
                  grande={v.estado === "enviada"}
                />
              </div>
              {ehSocial &&
                (v.estado === "enviada" || v.estado === "aprovada") &&
                midiasDaVersao(v, extras, urls).length > 0 && (
                  <div className="mt-3">
                    <PreviaDestacada>
                      <PreviaComoPostado
                        perfil={
                          (cliente?.nome as string | undefined) ?? "perfil"
                        }
                        plataforma={peca.plataforma as string | null}
                        legenda={peca.legenda as string | null}
                        midias={midiasDaVersao(v, extras, urls)}
                      />
                    </PreviaDestacada>
                  </div>
                )}
              {ehSocial && v.estado === "enviada" && (
                <div className="mt-3">
                  <LegendaDoPost legenda={peca.legenda as string | null} />
                </div>
              )}
              {v.estado === "aprovada" && links.has(v.caminho) && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-2">
                  <span className="text-xs font-semibold text-green-900">
                    Baixar arquivos aprovados
                  </span>
                  <ul className="flex flex-col gap-1">
                    {[
                      { caminho: v.caminho, nome: v.nome },
                      ...extras
                        .filter((e) => e.versao_id === v.id)
                        .map((e) => ({ caminho: e.caminho, nome: e.nome })),
                    ].map((a) => (
                      <li key={a.caminho}>
                        {links.get(a.caminho) && (
                          <a
                            href={links.get(a.caminho)}
                            download={a.nome}
                            className="inline-flex items-center gap-2 text-sm font-medium text-green-900 underline-offset-2 hover:underline"
                          >
                            <Download className="size-4" aria-hidden="true" />
                            {a.nome}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {v.observacao && (
                <p className="mt-2 text-muted-foreground">{v.observacao}</p>
              )}
              {v.comentario_decisao && (
                <p className="mt-2 rounded-md bg-muted px-3 py-2 text-xs">
                  <strong>
                    {v.decidida_pela_equipe
                      ? "Registrado pela agência:"
                      : "Seu comentário:"}
                  </strong>{" "}
                  {v.comentario_decisao}
                </p>
              )}
              {v.estado === "enviada" &&
                (podeAprovar ? (
                  <div className="mt-3 border-t pt-3">
                    <DecidirVersao
                      comoCliente
                      pedidoId={peca.pedido_id as string}
                      versaoId={v.id}
                      rotulo={`V${v.numero} de ${peca.titulo}`}
                    />
                  </div>
                ) : (
                  <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
                    Você pode ver esta versão, mas quem aprova pela sua empresa
                    é outra pessoa. Se precisar, peça à agência para ajustar o
                    seu acesso.
                  </p>
                ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
