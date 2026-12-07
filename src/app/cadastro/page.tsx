import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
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
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <CadastroForm />
    </AuthCard>
  );
}
