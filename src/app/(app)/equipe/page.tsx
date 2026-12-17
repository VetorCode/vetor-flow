import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AvatarPessoa } from "@/components/avatar-pessoa";
import { carregarEquipe, textoPresenca } from "@/lib/equipe";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AparecerOnline } from "./aparecer";

export const metadata: Metadata = { title: "Equipe" };

export default function EquipePage() {
  return (
    <Suspense
      fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const supabase = await criarClienteServidor();
  const [equipe, { data: aparecer }] = await Promise.all([
    carregarEquipe(supabase, ativo.agencia.id),
    supabase.rpc("meu_aparecer_online"),
  ]);
  const ordenada = [...equipe].sort(
    (a, b) =>
      Number(b.online) - Number(a.online) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const online = equipe.filter((p) => p.online).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <p className="text-sm">
          <strong>{online}</strong>{" "}
          {online === 1 ? "pessoa online" : "pessoas online"} agora, de{" "}
          {equipe.length} na equipe.
        </p>
        <AparecerOnline aparecer={aparecer !== false} />
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ordenada.map((p) => (
          <li key={p.membroId}>
            <Link
              href={`/equipe/${p.membroId}`}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:bg-muted/50"
            >
              <AvatarPessoa nome={p.nome} foto={p.foto} online={p.online} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.nome}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {p.cargo}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {textoPresenca(p.online, p.vistoEm)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
