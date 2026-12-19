import { clienteEmFoco } from "@/lib/cliente-foco";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { enderecoProducao, lerFiltros } from "@/lib/producao";
import { ROTULO_TIPO_DO_FORMATO, type TipoDoFormato } from "@/lib/tipos-peca";
import { cn } from "@/lib/utils";
import { AvisosDoCliente } from "@/components/avisos-do-cliente";
import { aparenciaDoServico, perfilDeFiltros } from "@/lib/servicos";
import { carregarProducao } from "./dados";
import { carregarDatasDoMes } from "./datas";
import { BarraProducao } from "./filtros";
import { Calendario } from "./calendario";
import { Kanban } from "./kanban";
import { Tabela } from "./tabela";

export const metadata: Metadata = { title: "Produção" };

export default async function ProducaoPage({
  searchParams,
}: PageProps<"/producao">) {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const f = lerFiltros(await searchParams);
  f.cliente ??= await clienteEmFoco();
  const hojeMes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  })
    .format(new Date())
    .slice(0, 7);
  const mes = f.mes ?? hojeMes;
  let servicoNome: string | null = null;
  let servicoIcone: string | null = null;
  let servicoCor: string | null = null;
  if (f.servico) {
    const supabase = await criarClienteServidor();
    const { data: sv } = await supabase
      .from("servicos")
      .select("nome, icone, cor")
      .eq("agencia_id", ativo.agencia.id)
      .eq("id", f.servico)
      .maybeSingle();
    servicoNome = (sv?.nome as string | undefined) ?? null;
    servicoIcone = (sv?.icone as string | null | undefined) ?? null;
    servicoCor = (sv?.cor as string | null | undefined) ?? null;
  }
  const perfil = perfilDeFiltros(servicoNome);
  const aparencia = servicoNome
    ? aparenciaDoServico(servicoNome, servicoIcone, servicoCor)
    : null;
  // cada serviço abre na visão que faz sentido para ele (ex.: calendário no marketing digital)
  if (!f.vistaEscolhida) f.vista = perfil.vistaPadrao;
  // um período longo se lê em lista, não no calendário do mês
  if ((f.bimestre || f.semestre) && f.vista === "calendario")
    f.vista = "tabela";
  const [dados, datas] = await Promise.all([
    carregarProducao(f, mes),
    f.vista === "calendario"
      ? carregarDatasDoMes(mes, f.cliente)
      : Promise.resolve([]),
  ]);
  const podeCriar = temPermissao(ativo.cargo.permissoes, "pedidos.criar");

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="flex items-center gap-2.5 text-[26px] font-bold tracking-tight">
            {aparencia && (
              <span
                className="flex size-9 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: `${aparencia.cor}1f`,
                  color: aparencia.cor,
                }}
              >
                <aparencia.Icone className="size-5" aria-hidden="true" />
              </span>
            )}
            {servicoNome ? `Produção · ${servicoNome}` : "Produção"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            As peças dos seus clientes, etapa por etapa.{" "}
            <Link
              href="/pedidos"
              className="underline-offset-4 hover:underline"
            >
              Ver pedidos
            </Link>
          </p>
        </div>
        {podeCriar && (
          <Link
            href="/pedidos/novo"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary-strong"
          >
            <Plus className="size-4" /> Novo pedido
          </Link>
        )}
      </header>

      {f.cliente && (
        <Suspense fallback={null}>
          <AvisosDoCliente clienteId={f.cliente} />
        </Suspense>
      )}

      <nav
        aria-label="Filtrar por tipo de peça"
        className="flex flex-wrap gap-1.5"
      >
        <Link
          href={enderecoProducao(f, { tipo: null })}
          aria-current={!f.tipo ? "page" : undefined}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium",
            !f.tipo
              ? "border-primary bg-primary text-primary-foreground"
              : "hover:bg-muted",
          )}
        >
          Todos os tipos
        </Link>
        {(Object.keys(ROTULO_TIPO_DO_FORMATO) as TipoDoFormato[]).map((t) => (
          <Link
            key={t}
            href={enderecoProducao(f, { tipo: t })}
            aria-current={f.tipo === t ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              f.tipo === t
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            {ROTULO_TIPO_DO_FORMATO[t]}
          </Link>
        ))}
      </nav>

      <BarraProducao
        f={f}
        dados={dados}
        mes={mes}
        hojeMes={hojeMes}
        perfil={perfil}
      />

      <p className="text-sm text-muted-foreground" role="status">
        {dados.pecas.length} {dados.pecas.length === 1 ? "peça" : "peças"}
        {dados.limiteAtingido &&
          " (mostrando as primeiras 500: use os filtros para refinar)"}
        {f.vista === "kanban" &&
          " · a peça muda de coluna quando a etapa é concluída"}
      </p>

      {f.vista === "tabela" && <Tabela pecas={dados.pecas} />}
      {f.vista === "kanban" && (
        <Kanban pecas={dados.pecas} colunas={dados.colunas} />
      )}
      {f.vista === "calendario" && (
        <Calendario
          pecas={dados.pecas}
          datas={datas}
          f={f}
          mes={mes}
          hoje={dados.hoje}
        />
      )}
    </>
  );
}
