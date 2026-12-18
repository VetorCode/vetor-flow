import type { Metadata } from "next";
import { Suspense } from "react";
import { Marca, MarcaDaAgencia } from "@/components/marca";
import { PropostaVisual } from "@/components/proposta-visual";
import { logoDaAgencia } from "@/lib/marca-agencia";
import { lerPropostaPublica } from "@/lib/proposta-publica";

export const metadata: Metadata = {
  title: "Proposta",
  robots: { index: false, follow: false },
};

/** Página pública (sem login): quem tem o link lê a proposta. Só leitura. */
export default function PropostaPublicaPage({
  params,
}: PageProps<"/p/[slug]">) {
  return (
    <Suspense
      fallback={<div className="min-h-dvh animate-pulse bg-[#05080A]" />}
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dados = await lerPropostaPublica(slug);
  if (!dados)
    return (
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-4 px-5 py-16 text-center">
        <Marca largura={160} />
        <h1 className="text-xl font-bold tracking-tight">
          Esta proposta não está disponível
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          O link pode estar errado ou a proposta foi retirada. Fale com a
          agência para receber um link novo.
        </p>
      </div>
    );
  const logo = await logoDaAgencia(dados.agencia_id);
  return (
    <PropostaVisual
      slug={slug}
      d={dados}
      logo={<MarcaDaAgencia nome={dados.agencia} logo={logo} altura={44} />}
    />
  );
}
