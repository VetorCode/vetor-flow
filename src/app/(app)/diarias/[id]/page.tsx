import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { dataBr } from "@/lib/contratos";
import {
  COR_STATUS_DIARIA,
  ROTULO_CATEGORIA_BROLL,
  ROTULO_CATEGORIA_CHECKLIST,
  ROTULO_PERIODO,
  ROTULO_PRIORIDADE_BROLL,
  ROTULO_STATUS_DIARIA,
  progresso,
  type CategoriaBroll,
  type CategoriaChecklist,
  type PrioridadeBroll,
} from "@/lib/diarias";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import {
  aplicarChecklistPadrao,
  copiarEquipe,
  excluirItem,
  marcarItem,
  salvarBroll,
  salvarChecklist,
  salvarEquipe,
  salvarRoteiro,
} from "./actions";

export const metadata: Metadata = { title: "Diária" };

const campo =
  "h-9 rounded-md border border-input bg-card px-2 text-sm shadow-xs";
const area =
  "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export default function DiariaPage({ params }: PageProps<"/diarias/[id]">) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

type Linha = Record<string, unknown> & { id: string };

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ativo } = await obterSessao();
  if (ativo?.cargo.tipo === "cliente") redirect("/portal/diarias");
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const pode = temPermissao(ativo.cargo.permissoes, "pedidos.triar");

  const supabase = await criarClienteServidor();
  const { data: d } = await supabase
    .from("diarias")
    .select(
      "id, cliente_id, data, periodo, local, descricao, status, clientes(nome)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!d) notFound();

  const [equipe, checklist, broll, roteiros, outras] = await Promise.all([
    supabase
      .from("diaria_equipe")
      .select("id, funcao, nome, contato")
      .eq("diaria_id", id)
      .order("criado_em"),
    supabase
      .from("diaria_checklist")
      .select("id, item, categoria, feito")
      .eq("diaria_id", id)
      .order("criado_em"),
    supabase
      .from("diaria_broll")
      .select("id, descricao, categoria, prioridade, gravado")
      .eq("diaria_id", id)
      .order("criado_em"),
    supabase
      .from("diaria_roteiros")
      .select("id, titulo, conteudo, gravado")
      .eq("diaria_id", id)
      .order("ordem"),
    supabase
      .from("diarias")
      .select("id, data")
      .eq("cliente_id", d.cliente_id as string)
      .neq("id", id)
      .in("status", ["confirmada", "realizada", "solicitada"])
      .order("data", { ascending: false })
      .limit(20),
  ]);
  const clienteNome =
    (Array.isArray(d.clientes)
      ? d.clientes[0]?.nome
      : (d.clientes as { nome?: string } | null)?.nome) ?? "Cliente";
  const encerrada = ["recusada", "cancelada"].includes(d.status as string);
  const edita = pode && !encerrada;
  const status = d.status as keyof typeof ROTULO_STATUS_DIARIA;

  const itensEquipe = (equipe.data ?? []) as unknown as (Linha & {
    funcao: string;
    nome: string | null;
    contato: string | null;
  })[];
  const itensChecklist = (checklist.data ?? []) as unknown as (Linha & {
    item: string;
    categoria: CategoriaChecklist;
    feito: boolean;
  })[];
  const itensBroll = (broll.data ?? []) as unknown as (Linha & {
    descricao: string;
    categoria: CategoriaBroll;
    prioridade: PrioridadeBroll;
    gravado: boolean;
  })[];
  const itensRoteiro = (roteiros.data ?? []) as unknown as (Linha & {
    titulo: string;
    conteudo: string | null;
    gravado: boolean;
  })[];

  const remover = (tipo: string, itemId: string) => (
    <FormAcao acao={excluirItem} className="inline">
      <input type="hidden" name="diaria" value={id} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={itemId} />
      <BotaoEnviar variante="ghost" aria-label="Remover">
        <Trash2 className="size-4" />
      </BotaoEnviar>
    </FormAcao>
  );
  const marcar = (
    tipo: string,
    itemId: string,
    atual: boolean,
    rotulo: string,
  ) => (
    <FormAcao acao={marcarItem} className="inline">
      <input type="hidden" name="diaria" value={id} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={itemId} />
      <input type="hidden" name="feito" value={String(!atual)} />
      <BotaoEnviar
        variante={atual ? "default" : "outline"}
        aria-label={atual ? `Desmarcar: ${rotulo}` : `Marcar: ${rotulo}`}
      >
        <Check className="size-4" />
      </BotaoEnviar>
    </FormAcao>
  );
  const barra = (feitos: number, total: number) => {
    const p = progresso(feitos, total);
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary"
            style={{ width: `${p.percentual}%` }}
          />
        </div>
        {p.texto}
      </div>
    );
  };

  const feitosChecklist = itensChecklist.filter((x) => x.feito).length;
  const gravadosBroll = itensBroll.filter((x) => x.gravado).length;
  const gravadosRoteiro = itensRoteiro.filter((x) => x.gravado).length;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/diarias"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" /> Diárias
      </Link>
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-bold tracking-tight">
            {clienteNome} · {dataBr(d.data as string)}
          </h1>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              COR_STATUS_DIARIA[status],
            )}
          >
            {ROTULO_STATUS_DIARIA[status]}
          </span>
        </div>
        <p className="text-sm">
          {ROTULO_PERIODO[d.periodo as keyof typeof ROTULO_PERIODO]} ·{" "}
          {d.local as string}
        </p>
        <p className="text-sm text-muted-foreground">{d.descricao as string}</p>
        {encerrada && (
          <p className="text-sm font-medium text-amber-700">
            Diária {ROTULO_STATUS_DIARIA[status].toLowerCase()}: o preparo fica
            só para consulta.
          </p>
        )}
      </header>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <h2 className="text-base font-semibold">Equipe</h2>
        {itensEquipe.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Ninguém na equipe ainda.
          </p>
        )}
        <ul className="flex flex-col gap-1">
          {itensEquipe.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                <strong>{p.funcao}</strong>
                {p.nome ? ` · ${p.nome}` : ""}
                {p.contato ? ` · ${p.contato}` : ""}
              </span>
              {edita && remover("equipe", p.id)}
            </li>
          ))}
        </ul>
        {edita && (
          <>
            <FormAcao
              acao={salvarEquipe}
              limparAoSalvar
              className="flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="diaria" value={id} />
              <Input
                name="funcao"
                required
                maxLength={80}
                placeholder="Função (ex.: Diretor de fotografia)"
                className="w-60"
                aria-label="Função"
              />
              <Input
                name="nome"
                maxLength={120}
                placeholder="Nome"
                className="w-44"
                aria-label="Nome"
              />
              <Input
                name="contato"
                maxLength={120}
                placeholder="Telefone ou e-mail"
                className="w-48"
                aria-label="Contato"
              />
              <BotaoEnviar>Adicionar</BotaoEnviar>
            </FormAcao>
            {(outras.data ?? []).length > 0 && (
              <FormAcao
                acao={copiarEquipe}
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="diaria" value={id} />
                <select
                  name="origem"
                  className={campo}
                  aria-label="Copiar a equipe de"
                >
                  {(outras.data ?? []).map((o) => (
                    <option key={o.id as string} value={o.id as string}>
                      Diária de {dataBr(o.data as string)}
                    </option>
                  ))}
                </select>
                <BotaoEnviar variante="outline">
                  Copiar equipe dessa diária
                </BotaoEnviar>
              </FormAcao>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Checklist</h2>
          {itensChecklist.length > 0 &&
            barra(feitosChecklist, itensChecklist.length)}
        </div>
        {itensChecklist.length === 0 && edita && (
          <FormAcao
            acao={aplicarChecklistPadrao}
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="diaria" value={id} />
            <p className="text-sm text-muted-foreground">
              Comece pelo checklist padrão (16 itens que você edita) ou crie o
              seu.
            </p>
            <BotaoEnviar variante="outline">Usar checklist padrão</BotaoEnviar>
          </FormAcao>
        )}
        {(Object.keys(ROTULO_CATEGORIA_CHECKLIST) as CategoriaChecklist[]).map(
          (cat) => {
            const lista = itensChecklist.filter((x) => x.categoria === cat);
            if (!lista.length) return null;
            return (
              <div key={cat} className="flex flex-col gap-1">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {ROTULO_CATEGORIA_CHECKLIST[cat]}
                </h3>
                <ul className="flex flex-col gap-1">
                  {lista.map((x) => (
                    <li
                      key={x.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span
                        className={
                          x.feito ? "text-muted-foreground line-through" : ""
                        }
                      >
                        {x.item}
                      </span>
                      {edita && (
                        <span className="flex items-center gap-1">
                          {marcar("checklist", x.id, x.feito, x.item)}
                          {remover("checklist", x.id)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          },
        )}
        {edita && (
          <FormAcao
            acao={salvarChecklist}
            limparAoSalvar
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="diaria" value={id} />
            <Input
              name="item"
              required
              maxLength={200}
              placeholder="Novo item"
              className="w-72"
              aria-label="Novo item"
            />
            <select name="categoria" className={campo} aria-label="Categoria">
              {(
                Object.keys(ROTULO_CATEGORIA_CHECKLIST) as CategoriaChecklist[]
              ).map((c) => (
                <option key={c} value={c}>
                  {ROTULO_CATEGORIA_CHECKLIST[c]}
                </option>
              ))}
            </select>
            <BotaoEnviar>Adicionar</BotaoEnviar>
          </FormAcao>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">B-roll</h2>
          {itensBroll.length > 0 && barra(gravadosBroll, itensBroll.length)}
        </div>
        {itensBroll.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma cena listada.</p>
        )}
        <ul className="flex flex-col gap-1">
          {itensBroll.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span
                className={
                  b.gravado ? "text-muted-foreground line-through" : ""
                }
              >
                {b.descricao}
                <span className="ml-2 text-xs text-muted-foreground no-underline">
                  {ROTULO_CATEGORIA_BROLL[b.categoria]} · prioridade{" "}
                  {ROTULO_PRIORIDADE_BROLL[b.prioridade].toLowerCase()}
                </span>
              </span>
              {edita && (
                <span className="flex items-center gap-1">
                  {marcar("broll", b.id, b.gravado, b.descricao)}
                  {remover("broll", b.id)}
                </span>
              )}
            </li>
          ))}
        </ul>
        {edita && (
          <FormAcao
            acao={salvarBroll}
            limparAoSalvar
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="diaria" value={id} />
            <Input
              name="descricao"
              required
              maxLength={300}
              placeholder="Cena (ex.: plantadeira em movimento)"
              className="w-72"
              aria-label="Cena"
            />
            <select
              name="categoria"
              className={campo}
              aria-label="Tipo de cena"
            >
              {(Object.keys(ROTULO_CATEGORIA_BROLL) as CategoriaBroll[]).map(
                (c) => (
                  <option key={c} value={c}>
                    {ROTULO_CATEGORIA_BROLL[c]}
                  </option>
                ),
              )}
            </select>
            <select
              name="prioridade"
              defaultValue="media"
              className={campo}
              aria-label="Prioridade"
            >
              {(Object.keys(ROTULO_PRIORIDADE_BROLL) as PrioridadeBroll[]).map(
                (c) => (
                  <option key={c} value={c}>
                    {ROTULO_PRIORIDADE_BROLL[c]}
                  </option>
                ),
              )}
            </select>
            <BotaoEnviar>Adicionar</BotaoEnviar>
          </FormAcao>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Roteiro</h2>
          {itensRoteiro.length > 0 &&
            barra(gravadosRoteiro, itensRoteiro.length)}
        </div>
        {itensRoteiro.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum roteiro ainda.</p>
        )}
        {itensRoteiro.map((r) => (
          <details key={r.id} className="rounded-lg border bg-muted/20">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
              <span
                className={
                  r.gravado ? "text-muted-foreground line-through" : ""
                }
              >
                {r.titulo}
              </span>
              {r.gravado && (
                <span className="text-xs text-green-700">gravado</span>
              )}
            </summary>
            <div className="flex flex-col gap-2 p-3 pt-1">
              {edita ? (
                <FormAcao acao={salvarRoteiro} className="flex flex-col gap-2">
                  <input type="hidden" name="diaria" value={id} />
                  <input type="hidden" name="id" value={r.id} />
                  <Input
                    name="titulo"
                    required
                    maxLength={160}
                    defaultValue={r.titulo}
                    aria-label="Título do roteiro"
                  />
                  <textarea
                    name="conteudo"
                    maxLength={20000}
                    defaultValue={r.conteudo ?? ""}
                    className={area}
                    aria-label="Texto do roteiro"
                  />
                  <div className="flex flex-wrap gap-2">
                    <BotaoEnviar>Salvar roteiro</BotaoEnviar>
                  </div>
                </FormAcao>
              ) : (
                <p className="text-sm whitespace-pre-line">{r.conteudo}</p>
              )}
              {edita && (
                <div className="flex items-center gap-2">
                  {marcar("roteiro", r.id, r.gravado, r.titulo)}
                  <span className="text-xs text-muted-foreground">
                    {r.gravado ? "Gravado" : "Marcar como gravado"}
                  </span>
                  {remover("roteiro", r.id)}
                </div>
              )}
            </div>
          </details>
        ))}
        {edita && (
          <FormAcao
            acao={salvarRoteiro}
            limparAoSalvar
            className="flex flex-col gap-2"
          >
            <input type="hidden" name="diaria" value={id} />
            <Input
              name="titulo"
              required
              maxLength={160}
              placeholder="Título do roteiro (ex.: Abertura)"
              aria-label="Título do roteiro"
            />
            <textarea
              name="conteudo"
              maxLength={20000}
              placeholder="Texto, falas e planos"
              className={area}
              aria-label="Texto do roteiro"
            />
            <div>
              <BotaoEnviar>Adicionar roteiro</BotaoEnviar>
            </div>
          </FormAcao>
        )}
      </section>
    </div>
  );
}
