import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Compass, HelpCircle } from "lucide-react";
import { BuscaAjuda } from "@/components/ajuda/busca-ajuda";
import {
  artigosDo,
  categoriasDo,
  indiceDeBusca,
  perguntasDo,
  publicoDoCargo,
} from "@/lib/ajuda";
import { obterSessao } from "@/lib/sessao";
import { reabrirTour } from "@/app/(app)/primeiros-passos/actions";

export const metadata: Metadata = { title: "Central de ajuda" };

/** Artigos que quem chega agora deve ler primeiro. */
const COMECE_POR_AQUI = {
  equipe: ["como-funciona", "menu-e-telas", "criar-pedido", "triar-pedido"],
  cliente: ["portal-primeiros-passos", "portal-aprovar", "portal-novo-pedido"],
} as const;

export default async function AjudaPage() {
  const { ativo } = await obterSessao();
  const publico = publicoDoCargo(ativo?.cargo.tipo);
  const artigos = artigosDo(publico);
  const categorias = categoriasDo(publico);
  const inicio = COMECE_POR_AQUI[publico]
    .map((s) => artigos.find((a) => a.slug === s))
    .filter((a) => !!a);

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">
          Central de ajuda
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tutoriais passo a passo e respostas para as dúvidas mais comuns.
        </p>
      </header>

      <BuscaAjuda indice={indiceDeBusca(publico)} />

      {publico === "equipe" && (
        <section
          aria-labelledby="tour"
          className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4"
        >
          <Compass className="size-6 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="tour" className="text-sm font-semibold">
              Tour de primeiros passos
            </h2>
            <p className="text-[13px] text-muted-foreground">
              Onde fica cada função e por onde começar.
            </p>
          </div>
          <Link
            href="/primeiros-passos"
            className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Abrir o tour
          </Link>
          <form action={reabrirTour}>
            <button
              type="submit"
              className="h-9 rounded-lg border px-3.5 text-sm font-medium hover:bg-muted"
            >
              Mostrar o pop-up de novo
            </button>
          </form>
        </section>
      )}

      <section aria-labelledby="comece" className="flex flex-col gap-3">
        <h2 id="comece" className="text-base font-semibold">
          Comece por aqui
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {inicio.map((a) => (
            <li key={a.slug}>
              <Link
                href={`/ajuda/${a.slug}`}
                className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60"
              >
                <BookOpen
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    {a.titulo}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">
                    {a.resumo}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="temas" className="flex flex-col gap-3">
        <h2 id="temas" className="text-base font-semibold">
          Por assunto
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          {categorias.map((c) => {
            const lista = artigos.filter((a) => a.categoria === c.id);
            return (
              <div
                key={c.id}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4"
              >
                <div>
                  <h3 className="text-[15px] font-semibold">{c.titulo}</h3>
                  <p className="text-[13px] text-muted-foreground">
                    {c.descricao}
                  </p>
                </div>
                <ul className="flex flex-col gap-1.5">
                  {lista.map((a) => (
                    <li key={a.slug}>
                      <Link
                        href={`/ajuda/${a.slug}`}
                        className="text-sm text-primary hover:underline"
                      >
                        {a.titulo}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <Link
        href="/ajuda/faq"
        className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60"
      >
        <HelpCircle
          className="size-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            Perguntas frequentes
          </span>
          <span className="text-[13px] text-muted-foreground">
            {perguntasDo(publico).length} respostas rápidas, por assunto.
          </span>
        </span>
        <ArrowRight
          className="size-4 text-muted-foreground"
          aria-hidden="true"
        />
      </Link>
    </>
  );
}
