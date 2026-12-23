import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bell } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataHoraBr } from "@/lib/arquivos";
import {
  COR_NOTIFICACAO,
  ROTULO_NOTIFICACAO,
  type TipoNotificacao,
} from "@/lib/notificacoes";
import { cn } from "@/lib/utils";
import {
  abrirNotificacao,
  limparNotificacoes,
  marcarTodasLidas,
} from "./actions";

export const metadata: Metadata = { title: "Notificações" };

/** Avisos de quem precisa agir: a etapa chegou, foi escalado, devolveram, comentaram, pedido para triar. */
export default async function NotificacoesPage() {
  const { ativo } = await obterSessao();
  if (!ativo) notFound();
  const cliente = ativo.cargo.tipo === "cliente";
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("notificacoes")
    .select("id, tipo, titulo, texto, lida_em, criado_em")
    .is("excluido_em", null)
    .order("criado_em", { ascending: false })
    .limit(60);
  const itens = data ?? [];
  const naoLidas = itens.filter((n) => !n.lida_em).length;

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Notificações</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {naoLidas > 0
              ? `${naoLidas} ${naoLidas === 1 ? "aviso novo" : "avisos novos"}`
              : "Tudo em dia."}{" "}
            {cliente ? "Clique para abrir." : "Clique para abrir a tarefa."}
          </p>
        </div>
        {itens.length > 0 && (
          <form action={limparNotificacoes}>
            <button
              type="submit"
              className="h-9 rounded-md border px-3 text-sm font-medium hover:bg-muted"
            >
              Limpar notificações
            </button>
          </form>
        )}
        {naoLidas > 0 && (
          <form action={marcarTodasLidas}>
            <button
              type="submit"
              className="h-9 rounded-md border px-3 text-sm font-medium hover:bg-muted"
            >
              Marcar todas como lidas
            </button>
          </form>
        )}
      </header>

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border bg-card px-5 py-12 text-center text-sm text-muted-foreground">
          <Bell className="size-8" />
          {cliente
            ? "Você será avisado aqui quando houver peça para aprovar, relatório novo ou resposta da agência."
            : "Você será avisado aqui quando uma etapa chegar até você."}
        </div>
      ) : (
        <ul className="overflow-hidden rounded-xl border bg-card">
          {itens.map((n) => (
            <li key={n.id} className="border-b border-border/80 last:border-0">
              <form action={abrirNotificacao}>
                <input type="hidden" name="id" value={n.id} />
                <button
                  type="submit"
                  className={cn(
                    "flex w-full items-start gap-3 px-5 py-3.5 text-left",
                    n.lida_em
                      ? "bg-muted text-muted-foreground hover:bg-muted/70"
                      : "bg-white text-foreground hover:bg-accent/40 dark:bg-card",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      n.lida_em ? "bg-transparent" : "bg-primary",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-sm",
                        !n.lida_em && "font-semibold",
                      )}
                    >
                      {n.titulo}
                    </span>
                    {n.texto && (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {n.texto}
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold uppercase",
                      COR_NOTIFICACAO[n.tipo as TipoNotificacao],
                    )}
                  >
                    {ROTULO_NOTIFICACAO[n.tipo as TipoNotificacao]}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {dataHoraBr(n.criado_em as string)}
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
