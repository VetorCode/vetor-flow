import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { iniciais } from "@/lib/texto";

export const metadata: Metadata = { title: "Membros" };

type Linha = { id: string; pessoa_id: string; cargo_id: string; ativo: boolean };

export default async function MembrosPage() {
  const { ativo } = await obterSessao();
  const pode =
    temPermissao(ativo?.cargo.permissoes, "membros.gerenciar") ||
    temPermissao(ativo?.cargo.permissoes, "configuracoes.editar");
  if (!ativo || !pode) notFound();

  // O RLS já limita tudo à agência ativa; o filtro explícito só deixa a intenção clara.
  const supabase = await criarClienteServidor();
  const [{ data: membros }, { data: cargos }] = await Promise.all([
    supabase
      .from("membros")
      .select("id, pessoa_id, cargo_id, ativo")
      .eq("agencia_id", ativo.agencia.id)
      .is("excluido_em", null)
      .returns<Linha[]>(),
    supabase.from("cargos").select("id, nome, tipo").eq("agencia_id", ativo.agencia.id),
  ]);
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome, email")
    .in("id", (membros ?? []).map((m) => m.pessoa_id));

  const linhas = (membros ?? [])
    .map((m) => ({
      ...m,
      pessoa: pessoas?.find((p) => p.id === m.pessoa_id),
      cargo: cargos?.find((c) => c.id === m.cargo_id),
    }))
    .sort((a, b) => (a.pessoa?.nome ?? "").localeCompare(b.pessoa?.nome ?? "", "pt-BR"));

  return (
    <>
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground">{ativo.agencia.nome}</p>
        <h1 className="text-[26px] font-bold tracking-tight">Membros</h1>
        <p className="mt-1 text-muted-foreground">Equipe e contatos de cliente com acesso a esta agência.</p>
      </header>

      <section aria-label="Lista de membros" className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Pessoa</th>
                <th scope="col" className="px-4 py-3 font-semibold">Cargo</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tipo</th>
                <th scope="col" className="px-4 py-3 font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                        {iniciais(l.pessoa?.nome ?? "")}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium">{l.pessoa?.nome}</div>
                        <div className="truncate text-xs text-muted-foreground">{l.pessoa?.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{l.cargo?.nome}</td>
                  <td className="px-4 py-3 text-muted-foreground">{l.cargo?.tipo === "cliente" ? "Cliente" : "Equipe"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${l.ativo ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {l.ativo ? "Ativo" : "Desativado"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">Convites e edição de cargos chegam na fase 1.</p>
    </>
  );
}
