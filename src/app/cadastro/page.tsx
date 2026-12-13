import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { AvisoConvite, LinkComRetorno } from "@/components/link-com-retorno";
import { CadastroForm } from "./cadastro-form";

export const metadata: Metadata = { title: "Criar conta" };

export default function CadastroPage() {
  return (
    <AuthCard
      titulo="Criar conta"
      descricao="Depois de criar a conta, você cria sua agência ou aceita o convite que recebeu."
      rodape={
        <>
          Já tem conta?{" "}
          <Suspense
            fallback={
              <span className="font-semibold text-primary">Entrar</span>
            }
          >
            <LinkComRetorno href="/login">Entrar</LinkComRetorno>
          </Suspense>
        </>
      }
    >
      <Suspense fallback={<div className="h-80" />}>
        <AvisoConvite />
        <CadastroForm google={process.env.LOGIN_GOOGLE === "1"} />
      </Suspense>
    </AuthCard>
  );
}
