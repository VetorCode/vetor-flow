import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { BuscaAjuda } from "@/components/ajuda/busca-ajuda";
import {
  categoriasDo,
  indiceDeBusca,
  perguntasDo,
  publicoDoCargo,
} from "@/lib/ajuda";
import { obterSessao } from "@/lib/sessao";

export const metadata: Metadata = { title: "Perguntas frequentes" };

export default async function FaqPage() {
  const { ativo } = await obterSessao();
  const publico = publicoDoCargo(ativo?.cargo.tipo);
  const perguntas = perguntasDo(publico);
  const categorias = categoriasDo(publico).filter((c) =>
    perguntas.some((p) => p.categoria === c.id),
  );

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <nav aria-label="Você está em" className="text-sm">
        <Link
          href="/ajuda"
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Central de ajuda
        </Link>
      </nav>

      <header>
        <h1 className="text-[26px] font-bold tracking-tight">
          Perguntas frequentes
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Respostas rápidas. Clique na pergunta para abrir.
        </p>
      </header>

      <BuscaAjuda indice={indiceDeBusca(publico)} />

      {categorias.map((c) => (
        <section
          key={c.id}
          aria-labelledby={`cat-${c.id}`}
          className="flex flex-col gap-2"
        >
          <h2 id={`cat-${c.id}`} className="text-base font-semibold">
            {c.titulo}
          </h2>
          <div className="flex flex-col divide-y rounded-xl border bg-card">
            {perguntas
              .filter((p) => p.categoria === c.id)
              .map((p) => (
                <details
                  key={p.id}
                  id={p.id}
                  className="group scroll-mt-20 p-4 open:bg-muted/30"
                >
                  <summary className="cursor-pointer list-none text-sm font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                    <span className="mr-2 inline-block text-muted-foreground transition-transform group-open:rotate-90">
                      ›
                    </span>
                    {p.pergunta}
                  </summary>
                  <div className="mt-3 flex flex-col gap-2 pl-5 text-sm leading-relaxed">
                    <p>{p.resposta}</p>
                    {p.artigo && (
                      <Link
                        href={`/ajuda/${p.artigo}`}
                        className="w-fit text-primary hover:underline"
                      >
                        Ver o passo a passo
                      </Link>
                    )}
                  </div>
                </details>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
