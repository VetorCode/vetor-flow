import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarHeart, Settings, Siren } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { temPermissao } from "@/lib/permissoes";
import { dataBr } from "@/lib/contratos";
import {
  O_QUE_FAZER,
  ROTULO_PERFIL,
  ROTULO_RISCO,
  ROTULO_SINAL,
  lerFiltrosPainel,
  resumirPorCliente,
  type NivelRisco,
} from "@/lib/painel";
import { cn } from "@/lib/utils";
import { BoasVindas } from "@/components/boas-vindas";
import { carregarPainel } from "./dados";
import { FiltrosDoPainel } from "./filtros";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Painel" };

const COR_RISCO: Record<NivelRisco, string> = {
  alto: "border-red-200 bg-red-50 text-red-800",
  medio: "border-amber-200 bg-amber-50 text-amber-900",
  atencao: "border-sky-200 bg-sky-50 text-sky-900",
};
const COR_GRAVIDADE = {
  3: "bg-red-100 text-red-800",
  2: "bg-amber-100 text-amber-900",
  1: "bg-sky-100 text-sky-900",
} as const;
const ROTULO_GRAVIDADE = { 3: "Crítico", 2: "Alerta", 1: "Atenção" } as const;

function Bloco({
  titulo,
  children,
  vazio,
}: {
  titulo: string;
  children?: React.ReactNode;
  vazio?: string;
}) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{titulo}</h2>
      <div className="mt-3">
        {children ?? <p className="text-sm text-muted-foreground">{vazio}</p>}
      </div>
    </section>
  );
}

async function Conteudo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtros = lerFiltrosPainel(await searchParams);
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const supabase = await criarClienteServidor();
  const [p, { data: listaClientes }] = await Promise.all([
    carregarPainel(ativo.agencia.id, ativo.cargo.permissoes, filtros),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", ativo.agencia.id)
      .in("status", ["ativo", "prospect"])
      .is("excluido_em", null)
      .order("nome")
      .limit(500),
  ]);
  const podeConfigurar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );
  const resumos = resumirPorCliente(p.sinais);
  const ordenados = [...p.sinais].sort(
    (a, b) =>
      b.gravidade - a.gravidade || a.cliente.localeCompare(b.cliente, "pt-BR"),
  );
  const nenhum = Object.values(p.ligado).every((v) => !v);
  // emergências abertas: quem tria (dono, gestor, atendimento) vê o aviso no topo
  const { count: emergenciasAbertas } = temPermissao(
    ativo.cargo.permissoes,
    "pedidos.triar",
  )
    ? await supabase
        .from("emergencias")
        .select("id", { count: "exact", head: true })
        .eq("status", "aberta")
    : { count: 0 };

  return (
    <>
      {(emergenciasAbertas ?? 0) > 0 && (
        <Link
          href="/emergencias"
          className="flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800 hover:bg-red-100"
        >
          <Siren className="size-5 shrink-0" aria-hidden="true" />
          {emergenciasAbertas === 1
            ? "Há 1 emergência aberta de cliente. Toque para atender."
            : `Há ${emergenciasAbertas} emergências abertas de clientes. Toque para atender.`}
        </Link>
      )}
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">Painel</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Visão de {ROTULO_PERFIL[p.perfil].toLowerCase()}: o que pede sua
            atenção para a parceria com o cliente não esfriar.
          </p>
        </div>
        {podeConfigurar && (
          <Link
            href="/configuracoes/painel"
            className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm hover:bg-muted"
          >
            <Settings className="size-4" aria-hidden="true" />
            Configurar painel
          </Link>
        )}
      </header>

      <FiltrosDoPainel
        clientes={(listaClientes ?? []) as { id: string; nome: string }[]}
        filtros={filtros}
      />

      {nenhum && (
        <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Todos os blocos do painel estão desligados para o seu perfil.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {p.ligado.diagnostico && (
          <div className="lg:col-span-2">
            <Bloco
              titulo="Saúde das parcerias"
              vazio="Nenhum cliente com sinal de risco agora. Parcerias em dia."
            >
              {resumos.length > 0 && (
                <ul className="grid gap-3 md:grid-cols-2">
                  {resumos.map((r) => (
                    <li
                      key={r.clienteId}
                      className={cn(
                        "rounded-lg border p-4",
                        COR_RISCO[r.nivel],
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/clientes/${r.clienteId}`}
                          className="font-semibold underline-offset-4 hover:underline"
                        >
                          {r.cliente}
                        </Link>
                        <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-semibold">
                          {ROTULO_RISCO[r.nivel]}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-2 text-sm">
                        {r.sinais.map((s) => (
                          <li key={s.codigo}>
                            <span className="font-medium">{s.detalhe}.</span>{" "}
                            <span className="opacity-90">
                              {O_QUE_FAZER[s.codigo]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </Bloco>
          </div>
        )}

        {p.ligado.atencao && (
          <Bloco titulo="Atenção agora" vazio="Sem alertas no momento.">
            {ordenados.length > 0 && (
              <ul className="divide-y">
                {ordenados.map((s) => (
                  <li
                    key={`${s.cliente_id}-${s.codigo}`}
                    className="flex items-start gap-3 py-2.5 text-sm"
                  >
                    <span
                      className={cn(
                        "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                        COR_GRAVIDADE[s.gravidade],
                      )}
                    >
                      {ROTULO_GRAVIDADE[s.gravidade]}
                    </span>
                    <span className="flex-1">
                      <Link
                        href={`/clientes/${s.cliente_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {s.cliente}
                      </Link>
                      <span className="text-muted-foreground">
                        {" "}
                        · {ROTULO_SINAL[s.codigo] ?? s.codigo}:{" "}
                      </span>
                      {s.detalhe}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.magic && (
          <Bloco titulo="Posts aprovados no mês (Magic Number)">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <div className="text-4xl font-bold tabular-nums">
                  {p.magic.total}
                </div>
                <div className="text-xs text-muted-foreground">
                  aprovados pelos clientes neste mês
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                {p.magic.total === p.magic.anterior
                  ? `igual ao mês anterior (${p.magic.anterior})`
                  : `${p.magic.total > p.magic.anterior ? "+" : "−"}${Math.abs(p.magic.total - p.magic.anterior)} que no mês anterior (${p.magic.anterior})`}
              </div>
            </div>
            {p.magic.clientes.length > 0 && (
              <ul className="mt-3 divide-y">
                {p.magic.clientes.map((c) => (
                  <li
                    key={c.clienteId}
                    className="flex items-center gap-3 py-1.5 text-sm"
                  >
                    <Link
                      href={`/clientes/${c.clienteId}`}
                      className="flex-1 font-medium underline-offset-4 hover:underline"
                    >
                      {c.cliente}
                    </Link>
                    <span className="tabular-nums text-muted-foreground">
                      {c.total} aprovado{c.total > 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.gargalo && (
          <Bloco
            titulo="Onde a produção está parada"
            vazio="Nenhuma tarefa em andamento."
          >
            {p.gargalos.length > 0 && (
              <ul className="divide-y">
                {p.gargalos.map((g) => (
                  <li
                    key={g.etapa}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 font-medium">
                      {g.etapa}
                      {g.comCliente && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · com o cliente
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {g.total} tarefa{g.total > 1 ? "s" : ""}
                    </span>
                    {g.maisAntigaDias > 0 && (
                      <span className="text-xs text-muted-foreground">
                        mais antiga há {g.maisAntigaDias} dia
                        {g.maisAntigaDias > 1 ? "s" : ""}
                      </span>
                    )}
                    {g.semDono > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                        {g.semDono} sem dono
                      </span>
                    )}
                    {g.atrasadas > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                        {g.atrasadas} atrasada{g.atrasadas > 1 ? "s" : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.andamento && (
          <Bloco
            titulo="Tarefas em andamento"
            vazio="Nenhuma tarefa em andamento."
          >
            {p.andamento.length > 0 && (
              <ul className="divide-y">
                {p.andamento.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1">
                      {t.pedidoId ? (
                        <Link
                          href={`/pedidos/${t.pedidoId}${t.pecaId ? `?peca=${t.pecaId}&etapa=${t.id}` : ""}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {t.etapa}
                        </Link>
                      ) : (
                        <span className="font-medium">{t.etapa}</span>
                      )}
                      <span className="text-muted-foreground">
                        {" "}
                        · {t.cliente}
                        {t.peca && ` · ${t.peca}`}
                      </span>
                    </span>
                    <span>{t.responsavel}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.dias > 0
                        ? `há ${t.dias} dia${t.dias > 1 ? "s" : ""}`
                        : "hoje"}
                    </span>
                    {t.atrasada && t.prazo && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                        atrasada ({t.prazo.split("-").reverse().join("/")})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.fluxo && (
          <Bloco titulo="Peças por etapa">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {p.fluxo.map((f) => (
                <li
                  key={f.status}
                  className="rounded-lg border bg-background px-3 py-2.5"
                >
                  <div className="text-2xl font-bold tabular-nums">
                    {f.total}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {f.rotulo}
                  </div>
                </li>
              ))}
            </ul>
          </Bloco>
        )}

        {p.ligado.carga && (
          <Bloco titulo="Carga da equipe" vazio="Nenhuma tarefa em aberto.">
            {p.carga.length > 0 && (
              <ul className="divide-y">
                {p.carga.map((c) => (
                  <li
                    key={c.pessoa}
                    className="flex items-center gap-3 py-2 text-sm"
                  >
                    <span className="flex-1 font-medium">{c.pessoa}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {c.abertas} em aberto
                    </span>
                    {c.atrasadas > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                        {c.atrasadas} atrasada{c.atrasadas > 1 ? "s" : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.devolucoes && (
          <Bloco
            titulo={`Refações e devoluções (${filtros.dias} dias)`}
            vazio="Nenhuma peça voltou para ajuste neste período."
          >
            {p.devolucoes.length > 0 && (
              <ul className="divide-y">
                {p.devolucoes.map((d) => (
                  <li
                    key={d.clienteId}
                    className="flex items-center gap-3 py-2 text-sm"
                  >
                    <Link
                      href={`/clientes/${d.clienteId}`}
                      className="flex-1 font-medium underline-offset-4 hover:underline"
                    >
                      {d.cliente}
                    </Link>
                    <span className="tabular-nums text-muted-foreground">
                      {d.rodadas} rodada{d.rodadas > 1 ? "s" : ""} em {d.pecas}{" "}
                      peça{d.pecas > 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.datas && (
          <Bloco
            titulo="Próximas datas dos clientes"
            vazio="Nenhuma data comemorativa nos próximos 30 dias."
          >
            {p.datas.length > 0 && (
              <ul className="divide-y">
                {p.datas.map((d) => (
                  <li
                    key={`${d.id}-${d.data}`}
                    className="flex items-center gap-3 py-2 text-sm"
                  >
                    <CalendarHeart
                      className="size-4 shrink-0 text-violet-600"
                      aria-hidden="true"
                    />
                    <span className="flex-1">
                      <span className="font-medium">{d.titulo}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {d.cliente}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {dataBr(d.data)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}
      </div>
    </>
  );
}

export default function PainelPage({ searchParams }: PageProps<"/painel">) {
  return (
    <>
      <Suspense fallback={null}>
        <BoasVindas />
      </Suspense>
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Carregando o painel…</p>
        }
      >
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}
