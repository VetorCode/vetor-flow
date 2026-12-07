import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { RecuperarForm } from "./recuperar-form";

export const metadata: Metadata = { title: "Esqueci minha senha" };

export default function RecuperarSenhaPage() {
  return (
    <AuthCard
      titulo="Esqueci minha senha"
      descricao="Digite seu e-mail. Mandamos um link para você criar uma senha nova. Serve também para quem sempre entrou por link e ainda não tem senha."
      rodape={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Voltar para o login
        </Link>
      }
    >
      <RecuperarForm />
    </AuthCard>
  );
}
