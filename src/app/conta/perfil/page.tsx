import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/texto";
import { PerfilForm } from "./perfil-form";

export const metadata: Metadata = { title: "Meu perfil" };

/** Fora da área com barra lateral: é a primeira tela de quem acabou de criar a conta. */
export default function PerfilPage({
  searchParams,
}: PageProps<"/conta/perfil">) {
  return (
    <Suspense
      fallback={
        <AuthCard titulo="Meu perfil">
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
  const primeiro = sp.primeiro === "1";
  const proximo = caminhoSeguro(
    typeof sp.proximo === "string" ? sp.proximo : undefined,
  );
  const { pessoa } = await obterSessao();

  const supabase = await criarClienteServidor();
  const [{ data: dados }, { data: extra }] = await Promise.all([
    supabase
      .from("pessoas")
      .select("nome, telefone")
      .eq("id", pessoa.id)
      .single(),
    supabase
      .from("pessoas_dados")
      .select("cpf, avisos_por_email")
      .eq("pessoa_id", pessoa.id)
      .maybeSingle(),
  ]);

  return (
    <AuthCard
      titulo={primeiro ? "Bem-vindo ao Vetor Flow" : "Meu perfil"}
      descricao={
        primeiro
          ? "Complete seu cadastro para a equipe te reconhecer e falar com você. Leva um minuto, e você pode preencher depois."
          : `Seus dados de ${pessoa.email}. O CPF só você vê.`
      }
    >
      <PerfilForm
        pessoaId={pessoa.id}
        nome={(dados?.nome as string) ?? ""}
        cpf={(extra?.cpf as string | null) ?? ""}
        telefone={(dados?.telefone as string | null) ?? ""}
        avisosPorEmail={extra?.avisos_por_email !== false}
        fotoUrl={pessoa.avatarUrl}
        primeiro={primeiro}
        proximo={proximo}
      />
    </AuthCard>
  );
}
