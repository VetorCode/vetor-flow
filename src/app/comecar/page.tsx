import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Marca } from "@/components/marca";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { sair } from "@/app/login/actions";
import { CriarAgenciaForm } from "./criar-agencia-form";

export const metadata: Metadata = { title: "Começar" };

type Convite = { id: string; agencia: string; cargo: string; cliente: string | null };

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
  const { pessoa, vinculos, perfilCompleto, termoAceito } = await obterSessao();
  if (!termoAceito) redirect("/conta/termo?proximo=/comecar");
  if (!perfilCompleto) redirect("/conta/perfil?primeiro=1&proximo=/comecar");
  if (vinculos.length) redirect("/");

  // Convidado? Vai direto para o convite (ou escolhe entre vários).
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("meus_convites");
  const convites = (data ?? []) as Convite[];
  if (convites.length === 1) redirect(`/convite/${convites[0].id}`);

  return (
    <div className="flex flex-col gap-5">
      {convites.length > 1 && (
        <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
          <h1 className="mb-1 text-xl font-bold tracking-tight">Você tem convites</h1>
          <p className="mb-4 text-sm text-muted-foreground">Escolha o convite que quer aceitar.</p>
          <ul className="flex flex-col gap-2">
            {convites.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/convite/${c.id}`}
                  className="flex items-center justify-between rounded-lg border px-4 py-3 hover:bg-muted"
                >
                  <span>
                    <span className="font-medium">{c.agencia}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.cargo}
                      {c.cliente && ` · ${c.cliente}`}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-primary">Ver convite</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
        <h2 className="mb-1 text-xl font-bold tracking-tight">Criar uma agência nova</h2>
        <p className="mb-6 text-sm text-muted-foreground">
          Você entrou como {pessoa.email} e ainda não faz parte de nenhuma agência. Se alguém vai convidar você, peça
          que o convite seja feito para este e-mail: ele aparece aqui sozinho. Se vai começar uma agência nova, dê um
          nome a ela e você será o dono.
        </p>
        <CriarAgenciaForm />
        <form action={sair} className="mt-4 text-center">
          <button type="submit" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Sair
          </button>
        </form>
      </div>
    </div>
  );
}
