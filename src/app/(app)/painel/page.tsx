import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  AlarmClock,
  BadgeCheck,
  HeartPulse,
  Layers,
  Settings,
  Siren,
} from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { temPermissao } from "@/lib/permissoes";
import {
  ROTULO_PERFIL,
  ROTULO_SINAL,
  lerFiltrosPainel,
  resumirPorCliente,
} from "@/lib/painel";
import { cn } from "@/lib/utils";
import { BoasVindas } from "@/components/boas-vindas";
import { carregarPainel } from "./dados";
import { FiltrosDoPainel } from "./filtros";
import { SaudeDasParcerias } from "./saude-parcerias";
import { Folhinha, Indicador, Legenda, LinhaDeBarra, Selo } from "./visuais";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Painel" };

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
  filtros.cliente ??= await clienteEmFoco();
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
  const atrasadasAbertas = p.andamento.filter((t) => t.atrasada).length;
  const pecasAtivas = p.fluxo.reduce((n, f) => n + f.total, 0);
  const riscoAlto = resumos.filter((r) => r.nivel === "alto").length;
  const kpis = [
    p.ligado.diagnostico && (
      <Indicador
        key="risco"
        rotulo="Clientes em risco"
        valor={resumos.length}
        Icone={HeartPulse}
        tom={
          riscoAlto > 0 ? "vermelho" : resumos.length > 0 ? "ambar" : "verde"
        }
        nota={
          resumos.length === 0
            ? "Parcerias em dia"
            : `${riscoAlto} com risco alto`
        }
      />
    ),
    p.ligado.andamento && (
      <Indicador
        key="atrasadas"
        rotulo="Tarefas atrasadas"
        valor={atrasadasAbertas}
        Icone={AlarmClock}
        tom={atrasadasAbertas > 0 ? "vermelho" : "verde"}
        nota={`de ${p.andamento.length} em andamento`}
      />
    ),
    p.ligado.fluxo && (
      <Indicador
        key="pecas"
        rotulo="Peças em fluxo"
        valor={pecasAtivas}
        Icone={Layers}
        nota="entre produção e aprovação"
      />
    ),
    p.ligado.magic && (
      <Indicador
        key="magic"
        rotulo="Posts aprovados no mês"
        valor={p.magic.total}
        Icone={BadgeCheck}
        tom="verde"
        variacao={p.magic.total - p.magic.anterior}
        nota={`mês anterior: ${p.magic.anterior}`}
      />
    ),
  ].filter(Boolean);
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

      {kpis.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis}</ul>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {p.ligado.diagnostico && (
          <div className="lg:col-span-2">
            <SaudeDasParcerias resumos={resumos} />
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
                <div className="text-5xl leading-none font-bold tabular-nums">
                  {p.magic.total}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  aprovados pelos clientes neste mês
                </div>
              </div>
              <div
                className={cn(
                  "mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                  p.magic.total > p.magic.anterior
                    ? "bg-emerald-100 text-emerald-800"
                    : p.magic.total < p.magic.anterior
                      ? "bg-red-100 text-red-800"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {p.magic.total === p.magic.anterior
                  ? `igual ao mês anterior (${p.magic.anterior})`
                  : `${p.magic.total > p.magic.anterior ? "+" : "−"}${Math.abs(p.magic.total - p.magic.anterior)} que no mês anterior (${p.magic.anterior})`}
              </div>
            </div>
            {p.magic.clientes.length > 0 && (
              <ul className="mt-3 divide-y">
                {p.magic.clientes.map((c) => (
                  <LinhaDeBarra
                    key={c.clienteId}
                    rotulo={c.cliente}
                    href={`/clientes/${c.clienteId}`}
                    maximo={Math.max(...p.magic.clientes.map((x) => x.total))}
                    segmentos={[
                      {
                        valor: c.total,
                        classe: "bg-emerald-500",
                        rotulo: "aprovados",
                      },
                    ]}
                    direita={`${c.total} aprovado${c.total > 1 ? "s" : ""}`}
                  />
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
              <>
                <Legenda
                  itens={[
                    { classe: "bg-primary", rotulo: "No prazo" },
                    { classe: "bg-red-500", rotulo: "Atrasadas" },
                  ]}
                />
                <ul className="divide-y">
                  {p.gargalos.map((g) => (
                    <LinhaDeBarra
                      key={g.etapa}
                      rotulo={`${g.etapa}${g.comCliente ? " · com o cliente" : ""}`}
                      maximo={Math.max(...p.gargalos.map((x) => x.total))}
                      segmentos={[
                        {
                          valor: g.total - g.atrasadas,
                          classe: "bg-primary",
                          rotulo: "no prazo",
                        },
                        {
                          valor: g.atrasadas,
                          classe: "bg-red-500",
                          rotulo: "atrasadas",
                        },
                      ]}
                      direita={`${g.total} tarefa${g.total > 1 ? "s" : ""}`}
                      detalhe={
                        <>
                          {g.maisAntigaDias > 0 && (
                            <Selo tom="neutro">
                              mais antiga há {g.maisAntigaDias} dia
                              {g.maisAntigaDias > 1 ? "s" : ""}
                            </Selo>
                          )}
                          {g.semDono > 0 && (
                            <Selo tom="ambar">{g.semDono} sem dono</Selo>
                          )}
                          {g.atrasadas > 0 && (
                            <Selo tom="vermelho">
                              {g.atrasadas} atrasada{g.atrasadas > 1 ? "s" : ""}
                            </Selo>
                          )}
                        </>
                      }
                    />
                  ))}
                </ul>
              </>
            )}
          </Bloco>
        )}

        {p.ligado.fluxo && (
          <Bloco titulo="Peças por etapa">
            <ul className="divide-y">
              {p.fluxo.map((f) => (
                <LinhaDeBarra
                  key={f.status}
                  rotulo={f.rotulo}
                  maximo={Math.max(1, ...p.fluxo.map((x) => x.total))}
                  segmentos={[
                    { valor: f.total, classe: "bg-primary", rotulo: "peças" },
                  ]}
                  direita={
                    <strong className="text-foreground">{f.total}</strong>
                  }
                />
              ))}
            </ul>
          </Bloco>
        )}

        {p.ligado.carga && (
          <Bloco titulo="Carga da equipe" vazio="Nenhuma tarefa em aberto.">
            {p.carga.length > 0 && (
              <>
                <Legenda
                  itens={[
                    { classe: "bg-primary", rotulo: "Em dia" },
                    { classe: "bg-red-500", rotulo: "Atrasadas" },
                  ]}
                />
                <ul className="divide-y">
                  {p.carga.map((c) => (
                    <LinhaDeBarra
                      key={c.pessoa}
                      rotulo={c.pessoa}
                      maximo={Math.max(...p.carga.map((x) => x.abertas))}
                      segmentos={[
                        {
                          valor: c.abertas - c.atrasadas,
                          classe: "bg-primary",
                          rotulo: "em dia",
                        },
                        {
                          valor: c.atrasadas,
                          classe: "bg-red-500",
                          rotulo: "atrasadas",
                        },
                      ]}
                      direita={`${c.abertas} em aberto${c.atrasadas > 0 ? ` · ${c.atrasadas} atrasada${c.atrasadas > 1 ? "s" : ""}` : ""}`}
                    />
                  ))}
                </ul>
              </>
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
                  <LinhaDeBarra
                    key={d.clienteId}
                    rotulo={d.cliente}
                    href={`/clientes/${d.clienteId}`}
                    maximo={Math.max(...p.devolucoes.map((x) => x.rodadas))}
                    segmentos={[
                      {
                        valor: d.rodadas,
                        classe: "bg-orange-500",
                        rotulo: "rodadas",
                      },
                    ]}
                    direita={`${d.rodadas} rodada${d.rodadas > 1 ? "s" : ""} em ${d.pecas} peça${d.pecas > 1 ? "s" : ""}`}
                  />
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
              <ul className="space-y-2.5">
                {p.datas.map((d) => (
                  <li
                    key={`${d.id}-${d.data}`}
                    className="flex items-center gap-3 text-sm"
                  >
                    <Folhinha iso={d.data} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {d.titulo}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {d.cliente}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Bloco>
        )}

        {p.ligado.andamento && (
          <div className="lg:col-span-2">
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
          </div>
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
