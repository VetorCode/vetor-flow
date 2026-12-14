import type { Metadata } from "next";
import { Suspense } from "react";
import { ApresentacaoProposta } from "@/components/apresentacao-proposta";
import { Marca, MarcaDaAgencia } from "@/components/marca";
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
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-5 py-8">
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}

async function Conteudo({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dados = await lerPropostaPublica(slug);
  if (!dados)
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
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
    <>
      <MarcaDaAgencia
        nome={dados.agencia}
        logo={logo}
        altura={44}
        className="self-start"
      />
      <ApresentacaoProposta d={dados} />
    </>
  );
}
