import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { AvisoConvite, LinkComRetorno } from "@/components/link-com-retorno";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <AuthCard
      titulo="Entrar"
      descricao="Acesso para equipes e clientes das agências."
      rodape={
        <>
          Ainda não tem conta?{" "}
          <Suspense
            fallback={
              <span className="font-semibold text-primary">Criar conta</span>
            }
          >
            <LinkComRetorno href="/cadastro">Criar conta</LinkComRetorno>
          </Suspense>
        </>
      }
    >
      <Suspense fallback={<div className="h-56" />}>
        <AvisoConvite />
        <LoginForm google={process.env.LOGIN_GOOGLE === "1"} />
      </Suspense>
    </AuthCard>
  );
}
