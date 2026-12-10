import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Circle } from "lucide-react";
import { PASSOS, passoFeito, proximoPasso, type Contagens } from "@/lib/tour";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Primeiros passos" };

export default async function PrimeirosPassosPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const supabase = await criarClienteServidor();
  const contar = async (
    tabela: "marca_arquivos" | "membros" | "clientes" | "contratos" | "pedidos",
  ) => {
    let q = supabase
      .from(tabela)
      .select("id", { count: "exact", head: true })
      .eq("agencia_id", ativo.agencia.id);
    if (tabela === "membros") q = q.eq("ativo", true);
    if (tabela === "marca_arquivos") q = q.is("cliente_id", null);
    const { count } = await q.is("excluido_em", null);
    return count ?? 0;
  };
  const [identidade, membros, clientes, contratos, pedidos] = await Promise.all(
    [
      contar("marca_arquivos"),
      contar("membros"),
      contar("clientes"),
      contar("contratos"),
      contar("pedidos"),
    ],
  );
  const n: Contagens = { identidade, membros, clientes, contratos, pedidos };
  const proximo = proximoPasso(n);
  const feitos = PASSOS.filter((p) => passoFeito(p.chave, n) === true).length;
  const medidos = PASSOS.filter((p) => passoFeito(p.chave, n) !== null).length;

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">
          Primeiros passos
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {proximo
            ? `Seis passos para a agência ${ativo.agencia.nome} funcionar. Já fez ${feitos} de ${medidos}; o próximo está destacado.`
            : `Tudo pronto na agência ${ativo.agencia.nome}. Você pode voltar aqui quando quiser.`}
        </p>
      </header>

      <ol className="grid gap-3 md:grid-cols-2">
        {PASSOS.map((p, i) => {
          const feito = passoFeito(p.chave, n);
          const destaque = p.chave === proximo;
          return (
            <li
              key={p.chave}
              className={cn(
                "flex flex-col gap-3 rounded-xl border bg-card p-5",
                destaque && "border-primary ring-1 ring-primary",
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    feito
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {feito ? (
                    <Check className="size-4" aria-label="Feito" />
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">
                    {p.titulo}
                    {destaque && (
                      <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                        Comece por aqui
                      </span>
                    )}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {p.texto}
                  </p>
                </div>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Circle className="size-2 fill-current" aria-hidden="true" />
                Onde fica: <strong className="font-medium">{p.onde}</strong>
              </p>
              <Link
                href={p.href}
                className={cn(
                  "mt-auto inline-flex h-9 items-center gap-1.5 self-start rounded-lg px-3.5 text-sm font-medium",
                  destaque
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "border hover:bg-muted",
                )}
              >
                {p.acao}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-muted-foreground">
        Ficou com dúvida?{" "}
        <Link href="/ajuda" className="font-medium text-primary underline">
          Abra a Central de ajuda
        </Link>
        .
      </p>
    </>
  );
}
