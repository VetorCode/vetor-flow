import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { dataBr } from "@/lib/contratos";
import { hojeIso } from "@/lib/pedidos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotoesPassagem } from "./botoes";

export const metadata: Metadata = { title: "Passagens entre áreas" };

const ROTULO_AREA: Record<string, string> = {
  administracao: "Administração",
  atendimento: "Atendimento",
  operacao: "Operação",
};

export default function PassagensPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const supabase = await criarClienteServidor();
  const ag = ativo.agencia.id;
  const foco = await clienteEmFoco();
  const { data } = await supabase
    .from("passagens")
    .select(
      "id, area, titulo, descricao, prazo, responsavel_id, situacao, feita_em, cliente_id, clientes(nome)",
    )
    .eq("agencia_id", ag)
    .is("excluido_em", null)
    .match(foco ? { cliente_id: foco } : {})
    .order("prazo", { ascending: true, nullsFirst: false })
    .limit(200);
  const { data: ms } = await supabase
    .from("membros")
    .select("id, pessoas(nome)")
    .eq("agencia_id", ag);
  const nomes = new Map(
    (ms ?? []).map((m) => [
      m.id as string,
      (m.pessoas as unknown as { nome: string } | null)?.nome ?? "",
    ]),
  );
  const hoje = hojeIso();
  const abertas = (data ?? []).filter((p) => p.situacao === "aberta");
  const feitas = (data ?? [])
    .filter((p) => p.situacao === "feita")
    .sort((a, b) => String(b.feita_em).localeCompare(String(a.feita_em)))
    .slice(0, 10);

  const cliente = (p: (typeof abertas)[number]) =>
    (p.clientes as unknown as { nome: string } | null)?.nome ?? "Cliente";

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Passagens entre áreas</h1>
        <p className="text-sm text-muted-foreground">
          Quando uma etapa fecha, o trabalho passa para a próxima área com
          prazo. Aqui estão as passagens que você pode assumir ou concluir.
        </p>
      </div>
      {abertas.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">
          Nenhuma passagem aberta.
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {abertas.map((p) => {
            const atrasada = p.prazo && String(p.prazo) < hoje;
            return (
              <Card key={p.id} className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded bg-cyan-100 px-2 py-0.5 text-cyan-800">
                    {ROTULO_AREA[p.area] ?? p.area}
                  </span>
                  {p.prazo && (
                    <span
                      className={
                        atrasada
                          ? "rounded bg-red-100 px-2 py-0.5 text-red-800"
                          : "text-muted-foreground"
                      }
                    >
                      {atrasada ? "Atrasada, prazo " : "Prazo "}
                      {dataBr(String(p.prazo))}
                    </span>
                  )}
                  {p.responsavel_id && (
                    <span className="text-muted-foreground">
                      Com {nomes.get(String(p.responsavel_id)) || "alguém"}
                    </span>
                  )}
                </div>
                <div className="font-medium">{p.titulo}</div>
                <Link
                  href={`/clientes/${p.cliente_id}`}
                  className="text-sm text-primary hover:underline"
                >
                  {cliente(p)}
                </Link>
                {p.descricao && (
                  <p className="text-sm text-muted-foreground">{p.descricao}</p>
                )}
                <BotoesPassagem
                  id={String(p.id)}
                  comResponsavel={!!p.responsavel_id}
                />
              </Card>
            );
          })}
        </div>
      )}
      {feitas.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            Concluídas recentemente
          </h2>
          {feitas.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <span>
                {p.titulo} · {cliente(p)}
              </span>
              <span className="text-muted-foreground">
                {ROTULO_AREA[p.area] ?? p.area}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
