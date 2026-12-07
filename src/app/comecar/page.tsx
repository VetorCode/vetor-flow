import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Marca } from "@/components/marca";
import { obterSessao } from "@/lib/sessao";
import { sair } from "@/app/login/actions";
import { CriarAgenciaForm } from "./criar-agencia-form";

export const metadata: Metadata = { title: "Criar agência" };

export default function ComecarPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Marca largura={180} />
        </div>
        <Suspense fallback={<div className="h-72 rounded-xl border bg-card" />}>
          <Conteudo />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo() {
  const { pessoa, vinculos } = await obterSessao();
  if (vinculos.length) redirect("/");

  return (
    <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
      <h1 className="mb-1 text-xl font-bold tracking-tight">Criar sua agência</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Você entrou como {pessoa.email} e ainda não faz parte de nenhuma agência. Se recebeu um convite, abra o link do
        e-mail. Se vai começar uma agência nova, dê um nome a ela: você será o dono.
      </p>
      <CriarAgenciaForm />
      <form action={sair} className="mt-4 text-center">
        <button type="submit" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Sair
        </button>
      </form>
    </div>
  );
}
