import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Área logada. A sessão é lida na hora da requisição, então tudo que depende
 * dela fica atrás de um Suspense (exigência do Cache Components).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<EsqueletoShell />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao.perfilCompleto) redirect("/conta/perfil?primeiro=1");
  if (!sessao.vinculos.length) redirect("/comecar");

  // avisos não lidos (só a equipe recebe); o RLS já limita aos da própria pessoa
  let naoLidas = 0;
  if (sessao.ativo?.cargo.tipo === "equipe") {
    const supabase = await criarClienteServidor();
    const { count } = await supabase
      .from("notificacoes")
      .select("id", { count: "exact", head: true })
      .is("lida_em", null)
      .is("excluido_em", null);
    naoLidas = count ?? 0;
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar sessao={sessao} naoLidas={naoLidas} />
      <main className="min-w-0 flex-1 px-5 py-7 md:px-9">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}

function EsqueletoShell() {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row" aria-busy="true">
      <div className="h-16 border-b bg-sidebar md:h-dvh md:w-60 md:border-r md:border-b-0" />
      <div className="flex-1 px-5 py-7 md:px-9">
        <div className="h-6 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
