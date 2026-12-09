import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { temPermissao } from "@/lib/permissoes";
import { AbasConfiguracoes } from "./abas";

/** Configurações: só para quem gerencia membros ou edita configurações. */
export default async function ConfiguracoesLayout({
  children,
}: LayoutProps<"/configuracoes">) {
  const { ativo } = await obterSessao();
  const p = ativo?.cargo.permissoes;
  if (
    !ativo ||
    !(
      temPermissao(p, "membros.gerenciar") ||
      temPermissao(p, "configuracoes.editar")
    )
  )
    notFound();

  return (
    <>
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground">
          {ativo.agencia.nome}
        </p>
        <h1 className="text-[26px] font-bold tracking-tight">Configurações</h1>
      </header>
      <AbasConfiguracoes />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
