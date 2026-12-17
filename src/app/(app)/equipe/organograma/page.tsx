import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AvatarPessoa } from "@/components/avatar-pessoa";
import {
  carregarEquipe,
  montarArvore,
  type NoDoOrganograma,
} from "@/lib/equipe";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Organograma" };

export default function OrganogramaPage() {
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
  const equipe = await carregarEquipe(supabase, ativo.agencia.id);
  const arvore = montarArvore(equipe);
  const temGestor = equipe.some((p) => p.gestorId);
  return (
    <>
      {!temGestor && (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Ninguém tem gestor definido ainda, então todos aparecem no mesmo
          nível. Dono e gestão escolhem o gestor direto de cada pessoa no perfil
          dela (Equipe, clique na pessoa).
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {arvore.map((n) => (
          <Ramo key={n.pessoa.membroId} no={n} />
        ))}
      </ul>
    </>
  );
}

function Ramo({ no }: { no: NoDoOrganograma }) {
  const p = no.pessoa;
  return (
    <li>
      <Link
        href={`/equipe/${p.membroId}`}
        className="inline-flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-muted/50"
      >
        <AvatarPessoa
          nome={p.nome}
          foto={p.foto}
          online={p.online}
          tamanho="sm"
        />
        <span>
          <span className="block font-semibold">{p.nome}</span>
          <span className="block text-xs text-muted-foreground">{p.cargo}</span>
        </span>
      </Link>
      {no.subordinados.length > 0 && (
        <ul className="mt-2 ml-5 flex flex-col gap-2 border-l pl-5">
          {no.subordinados.map((s) => (
            <Ramo key={s.pessoa.membroId} no={s} />
          ))}
        </ul>
      )}
    </li>
  );
}
