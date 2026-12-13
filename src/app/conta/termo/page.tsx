import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { obterSessao } from "@/lib/sessao";
import { caminhoSeguro } from "@/lib/texto";
import { TermoForm } from "./termo-form";

export const metadata: Metadata = { title: "Termo de uso" };

/** Fora da área com barra lateral: é a primeira tela de quem entra pela primeira vez (ou depois de o termo mudar). */
export default function TermoPage({ searchParams }: PageProps<"/conta/termo">) {
  return (
    <Suspense
      fallback={
        <AuthCard titulo="Antes de começar">
          <div className="h-72" aria-busy="true" />
        </AuthCard>
      }
    >
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const proximo = caminhoSeguro(typeof sp.proximo === "string" ? sp.proximo : undefined);
  const { termoAceito } = await obterSessao();
  if (termoAceito) redirect(proximo);
  return (
    <AuthCard
      titulo="Antes de começar"
      descricao="Leia o resumo das regras do Vetor Flow e confirme que concorda."
    >
      <TermoForm proximo={proximo} />
    </AuthCard>
  );
}
