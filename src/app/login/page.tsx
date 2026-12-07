import type { Metadata } from "next";
import { Suspense } from "react";
import { Marca } from "@/components/marca";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca largura={180} />
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
          <h1 className="mb-1 text-xl font-bold tracking-tight">Entrar</h1>
          <p className="mb-6 text-sm text-muted-foreground">Acesso para equipes e clientes das agências.</p>
          <Suspense fallback={<div className="h-56" />}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Sem conta? O acesso é por convite da sua agência.
        </p>
      </div>
    </main>
  );
}
