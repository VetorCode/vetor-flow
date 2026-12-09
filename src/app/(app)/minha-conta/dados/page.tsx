import type { Metadata } from "next";
import { PerfilForm } from "@/app/conta/perfil/perfil-form";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dados pessoais" };

export default async function DadosPage() {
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
    <section className="rounded-xl border bg-card p-5">
      <p className="mb-4 text-sm text-muted-foreground">O CPF só você vê.</p>
      <PerfilForm
        pessoaId={pessoa.id}
        nome={(dados?.nome as string) ?? ""}
        cpf={(extra?.cpf as string | null) ?? ""}
        telefone={(dados?.telefone as string | null) ?? ""}
        avisosPorEmail={extra?.avisos_por_email !== false}
        fotoUrl={pessoa.avatarUrl}
        primeiro={false}
        proximo="/minha-conta/dados"
      />
    </section>
  );
}
