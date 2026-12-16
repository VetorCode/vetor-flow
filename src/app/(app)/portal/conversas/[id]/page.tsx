import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import { dataHoraBr } from "@/lib/arquivos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/servico";
import { FormularioComentario } from "../../../pedidos/formulario-comentario";

export const metadata: Metadata = { title: "Conversa" };

/** Conversa em que a equipe marcou o cliente: ele lê os comentários dirigidos a ele e responde. */
export default function ConversaPage({
  params,
}: PageProps<"/portal/conversas/[id]">) {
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
  if (!ativo || ativo.cargo.tipo !== "cliente" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();
  const supabase = await criarClienteServidor();
  const { data: conversa } = await supabase.rpc("conversa_da_peca", {
    p_peca: id,
  });
  const info = conversa as {
    titulo: string;
    pode_responder: boolean;
  } | null;
  if (!info) notFound();

  const { data: comentarios } = await supabase
    .from("comentarios")
    .select(
      "id, tarefa_id, texto, criado_em, criado_por, autor_cliente, autor_nome",
    )
    .eq("peca_id", id)
    .eq("visivel_cliente", true)
    .is("excluido_em", null)
    .order("criado_em");
  const lista = comentarios ?? [];
  const ids = lista.map((c) => c.id as string);
  const { data: anexos } = ids.length
    ? await supabase
        .from("comentario_anexos")
        .select("id, comentario_id, nome, caminho")
        .in("comentario_id", ids)
        .is("excluido_em", null)
    : { data: [] };
  // o cliente só chega aqui por comentário que ele pode ver (RLS acima); o link do arquivo é assinado pelo servidor
  const urls = new Map<string, string>();
  const servico = criarClienteServico();
  const caminhos = (anexos ?? []).map((a) => a.caminho as string);
  if (servico && caminhos.length) {
    const { data } = await servico.storage
      .from("arquivos")
      .createSignedUrls(caminhos, 3600);
    for (const d of data ?? [])
      if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  const tarefa = [...lista].reverse().find((c) => c.tarefa_id)?.tarefa_id as
    string | undefined;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Link
        href="/"
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Voltar
      </Link>
      <div>
        <h1 className="text-xl font-semibold">{info.titulo}</h1>
        <p className="text-sm text-muted-foreground">
          Conversa com a equipe sobre esta peça.
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {lista.map((c) => (
          <li
            key={c.id as string}
            className={`rounded-lg border px-3 py-2.5 text-sm ${c.criado_por === pessoa.id ? "bg-accent/40" : "bg-card"}`}
          >
            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
              <strong className="text-foreground">
                {c.criado_por === pessoa.id
                  ? "Você"
                  : ((c.autor_nome as string | null) ?? "Equipe")}
              </strong>
              <span>{dataHoraBr(c.criado_em as string)}</span>
            </div>
            <p className="whitespace-pre-wrap">{c.texto as string}</p>
            {(anexos ?? []).some((a) => a.comentario_id === c.id) && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {(anexos ?? [])
                  .filter((a) => a.comentario_id === c.id)
                  .map((a) => (
                    <li key={a.id as string}>
                      <a
                        href={urls.get(a.caminho as string)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs hover:bg-muted"
                      >
                        <FileText className="size-3" aria-hidden="true" />
                        <span className="max-w-52 truncate">
                          {a.nome as string}
                        </span>
                      </a>
                    </li>
                  ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {info.pode_responder ? (
        <FormularioComentario
          pecaId={id}
          tarefaId={tarefa ?? null}
          pessoas={[]}
          placeholder="Escreva sua resposta…"
          ajuda="A equipe recebe um aviso da sua resposta."
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Seu acesso não permite responder. Fale com a equipe.
        </p>
      )}
    </div>
  );
}
