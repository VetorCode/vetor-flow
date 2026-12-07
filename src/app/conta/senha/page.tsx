import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { obterSessao } from "@/lib/sessao";
import { SenhaForm } from "./senha-form";

export const metadata: Metadata = { title: "Definir senha" };

/** Fora da área com barra lateral: serve também para quem chega pelo link de "Esqueci minha senha". */
export default function DefinirSenhaPage() {
  return (
    <AuthCard
      titulo="Definir senha"
      descricao={
        <Suspense fallback="Crie a senha que você vai usar para entrar.">
          <ContaAtual />
        </Suspense>
      }
      rodape={
        <Link href="/" className="font-semibold text-primary hover:underline">
          Voltar
        </Link>
      }
    >
      <SenhaForm />
    </AuthCard>
  );
}

async function ContaAtual() {
  const { pessoa } = await obterSessao();
  return <>Crie a senha que você vai usar para entrar com {pessoa.email}.</>;
}
