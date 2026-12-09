import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock, ShieldCheck } from "lucide-react";
import { Blocos } from "@/components/ajuda/blocos";
import {
  CATEGORIAS,
  artigosDo,
  obterArtigo,
  publicoDoCargo,
} from "@/lib/ajuda";
import { obterSessao } from "@/lib/sessao";

export const metadata: Metadata = { title: "Central de ajuda" };

export default async function ArtigoPage({
  params,
}: PageProps<"/ajuda/[slug]">) {
  const { slug } = await params;
  const { ativo } = await obterSessao();
  const publico = publicoDoCargo(ativo?.cargo.tipo);

  const artigo = obterArtigo(slug);
  const permitidos = artigosDo(publico);
  // quem não pode ler o artigo (cliente abrindo conteúdo da equipe) vê "não encontrado"
  if (!artigo || !permitidos.some((a) => a.slug === artigo.slug)) notFound();

  const categoria = CATEGORIAS.find((c) => c.id === artigo.categoria);
  const relacionados = (artigo.veja ?? [])
    .map((s) => permitidos.find((a) => a.slug === s))
    .filter((a) => !!a);

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <nav aria-label="Você está em" className="text-sm">
        <Link
          href="/ajuda"
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Central de ajuda
          {categoria ? ` / ${categoria.titulo}` : ""}
        </Link>
      </nav>

      <header className="flex flex-col gap-2">
        <h1 className="text-[26px] leading-tight font-bold tracking-tight">
          {artigo.titulo}
        </h1>
        <p className="text-muted-foreground">{artigo.resumo}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            Leitura de {artigo.minutos} min
          </span>
          {artigo.quem && (
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {artigo.quem}
            </span>
          )}
        </div>
      </header>

      <Blocos blocos={artigo.blocos} />

      {relacionados.length > 0 && (
        <section
          aria-labelledby="veja"
          className="flex flex-col gap-2 border-t pt-5"
        >
          <h2 id="veja" className="text-base font-semibold">
            Veja também
          </h2>
          <ul className="flex flex-col gap-1.5">
            {relacionados.map((a) => (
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
        </section>
      )}

      <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        Não resolveu?{" "}
        <Link
          href="/ajuda/faq"
          className="font-medium text-primary hover:underline"
        >
          Veja as perguntas frequentes
        </Link>{" "}
        {publico === "equipe"
          ? "ou fale com quem gerencia a sua agência."
          : "ou fale com o seu atendimento na agência."}
      </p>
    </article>
  );
}
