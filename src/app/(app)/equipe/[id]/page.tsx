import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Mail, Phone } from "lucide-react";
import { AvatarPessoa } from "@/components/avatar-pessoa";
import { carregarEquipe, linhaHierarquica, textoPresenca } from "@/lib/equipe";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { EscolherGestor } from "./gestor";

export const metadata: Metadata = { title: "Perfil da equipe" };

const ABAS = [
  { chave: "resumo", rotulo: "Resumo" },
  { chave: "organograma", rotulo: "Organograma" },
  { chave: "trabalho", rotulo: "Clientes e tarefas" },
] as const;

export default function PerfilPage({
  params,
  searchParams,
}: PageProps<"/equipe/[id]">) {
  return (
    <Suspense
      fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({
  params,
  searchParams,
}: Pick<PageProps<"/equipe/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const { aba: abaBruta } = await searchParams;
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();
  const supabase = await criarClienteServidor();
  const equipe = await carregarEquipe(supabase, ativo.agencia.id);
  const p = equipe.find((x) => x.membroId === id);
  if (!p) notFound();
  const aba = ABAS.find((a) => a.chave === abaBruta)?.chave ?? "resumo";
  const podeGerir = temPermissao(ativo.cargo.permissoes, "membros.gerenciar");
  const linha = linhaHierarquica(equipe, p.membroId);
  const gestor = equipe.find((x) => x.membroId === p.gestorId);
  const diretos = equipe.filter((x) => x.gestorId === p.membroId);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center gap-5 rounded-xl border bg-card p-5">
        <AvatarPessoa
          nome={p.nome}
          foto={p.foto}
          online={p.online}
          tamanho="lg"
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-semibold">{p.nome}</h2>
          <p className="text-sm text-muted-foreground">
            {[p.cargo, ...p.cargosExtras].join(" · ")}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm">
            <span
              className={cn(
                "size-2 rounded-full",
                p.online ? "bg-emerald-500" : "bg-zinc-400",
              )}
              aria-hidden
            />
            {textoPresenca(p.online, p.vistoEm)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {p.email && (
              <a
                href={`mailto:${p.email}`}
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 hover:bg-muted"
              >
                <Mail className="size-4" /> E-mail
              </a>
            )}
            {p.telefone && (
              <a
                href={`https://wa.me/${p.telefone.replace(/\D/g, "").replace(/^(?!55)/, "55")}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 hover:bg-muted"
              >
                <Phone className="size-4" /> WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      <nav
        aria-label="Perfil"
        className="-mx-1 flex gap-1 overflow-x-auto border-b"
      >
        {ABAS.map((a) => (
          <Link
            key={a.chave}
            href={`/equipe/${p.membroId}?aba=${a.chave}`}
            aria-current={aba === a.chave ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2.5 text-sm whitespace-nowrap",
              aba === a.chave
                ? "border-primary font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {aba === "resumo" && (
        <dl className="grid gap-4 rounded-xl border bg-card p-5 text-sm sm:grid-cols-2">
          <Dado
            rotulo="Cargo"
            valor={[p.cargo, ...p.cargosExtras].join(", ")}
          />
          <Dado rotulo="E-mail" valor={p.email} />
          <Dado rotulo="Telefone" valor={p.telefone ?? "Não informado"} />
          <Dado rotulo="Gestor direto" valor={gestor?.nome ?? "Sem gestor"} />
        </dl>
      )}

      {aba === "organograma" && (
        <div className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Linha hierárquica</h3>
            <ol className="flex flex-col gap-1.5 text-sm">
              {linha.map((x, i) => (
                <li key={x.membroId} style={{ marginLeft: i * 20 }}>
                  {x.membroId === p.membroId ? (
                    <strong>{x.nome}</strong>
                  ) : (
                    <Link
                      href={`/equipe/${x.membroId}?aba=organograma`}
                      className="text-primary hover:underline"
                    >
                      {x.nome}
                    </Link>
                  )}{" "}
                  <span className="text-muted-foreground">· {x.cargo}</span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Equipe direta</h3>
            {diretos.length ? (
              <ul className="flex flex-wrap gap-2">
                {diretos.map((x) => (
                  <li key={x.membroId}>
                    <Link
                      href={`/equipe/${x.membroId}`}
                      className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted"
                    >
                      <AvatarPessoa
                        nome={x.nome}
                        foto={x.foto}
                        online={x.online}
                        tamanho="sm"
                        className="scale-75"
                      />
                      {x.nome}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Ninguém responde diretamente a esta pessoa.
              </p>
            )}
          </div>
          {podeGerir && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Gestor direto</h3>
              <EscolherGestor
                membroId={p.membroId}
                gestorId={p.gestorId}
                opcoes={equipe
                  .filter((x) => x.membroId !== p.membroId)
                  .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
                  .map((x) => ({ id: x.membroId, nome: x.nome }))}
              />
            </div>
          )}
        </div>
      )}

      {aba === "trabalho" && (
        <Trabalho pessoaId={p.pessoaId} agencia={ativo.agencia.id} />
      )}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {rotulo}
      </dt>
      <dd className="mt-0.5">{valor || "—"}</dd>
    </div>
  );
}

/** Clientes que a pessoa atende e tarefas abertas dela (o que o RLS deixa ver para quem está olhando). */
async function Trabalho({
  pessoaId,
  agencia,
}: {
  pessoaId: string;
  agencia: string;
}) {
  const supabase = await criarClienteServidor();
  const [{ data: vinculos }, { data: tarefas }] = await Promise.all([
    supabase
      .from("cliente_equipe")
      .select("cliente_id, clientes(nome)")
      .eq("agencia_id", agencia)
      .eq("pessoa_id", pessoaId)
      .is("excluido_em", null),
    supabase
      .from("tarefas")
      .select("id, titulo, status, prazo, peca_id")
      .eq("agencia_id", agencia)
      .eq("pessoa_id", pessoaId)
      .in("status", ["pendente", "em_andamento"])
      .is("excluido_em", null)
      .order("prazo", { ascending: true, nullsFirst: false })
      .limit(50),
  ]);
  const clientes = (vinculos ?? [])
    .map((v) => ({
      id: v.cliente_id as string,
      nome:
        (v.clientes as unknown as { nome: string } | null)?.nome ?? "Cliente",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-xl border bg-card p-5">
        <h3 className="mb-2 text-sm font-semibold">
          Clientes que atende ({clientes.length})
        </h3>
        {clientes.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {clientes.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/clientes/${c.id}`}
                  className="text-primary hover:underline"
                >
                  {c.nome}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhum cliente que você possa ver.
          </p>
        )}
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h3 className="mb-2 text-sm font-semibold">
          Tarefas em aberto ({(tarefas ?? []).length})
        </h3>
        {(tarefas ?? []).length ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {(tarefas ?? []).map((t) => (
              <li key={t.id as string} className="flex justify-between gap-3">
                <span className="truncate">{t.titulo as string}</span>
                <span className="shrink-0 text-muted-foreground">
                  {t.prazo
                    ? new Date(`${t.prazo}T12:00:00`).toLocaleDateString(
                        "pt-BR",
                      )
                    : "sem prazo"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma tarefa em aberto que você possa ver.
          </p>
        )}
      </section>
    </div>
  );
}
