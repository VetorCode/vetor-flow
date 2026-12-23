import { AvisoSairSemSalvar } from "@/components/aviso-sair-sem-salvar";
import type { ServicoMenu } from "@/lib/servicos";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { BarraInferior } from "@/components/barra-inferior";
import { TopoMobile } from "@/components/topo-mobile";
import { BotaoSair } from "@/components/botao-sair";
import { RastroDeTelas } from "@/components/voltar";
import { AplicaTema } from "@/components/seletor-tema";
import { PresencaAtiva } from "@/components/presenca-ativa";
import { TourPopup } from "@/components/tour-popup";
import { temPermissao } from "@/lib/permissoes";
import { TrocaEmpresa } from "@/components/troca-empresa";
import { carteiraDaEquipe, clienteEmFoco } from "@/lib/cliente-foco";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { assinaturaDoPortal } from "@/lib/assinatura-portal";
import { iconeDaAgencia, logoDaAgencia } from "@/lib/marca-agencia";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Área logada. A sessão é lida na hora da requisição, então tudo que depende
 * dela fica atrás de um Suspense (exigência do Cache Components).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<EsqueletoShell />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao.termoAceito) redirect("/conta/termo");
  if (!sessao.perfilCompleto) redirect("/conta/perfil?primeiro=1");
  if (!sessao.vinculos.length) redirect("/comecar");
  if (sessao.ativo && sessao.ativo.agencia.status !== "ativa")
    return <AgenciaSuspensa agencia={sessao.ativo.agencia.nome} />;

  // avisos não lidos; o RLS já limita aos da própria pessoa
  let naoLidas = 0;
  let aguardandoAprovacao = 0;
  let mostrarTour = false;
  let temAssinatura = false;
  let podeSolicitar = false;
  let servicos: ServicoMenu[] = [];
  let empresas: Awaited<ReturnType<typeof empresaAtiva>>["empresas"] = [];
  let ativa: Awaited<ReturnType<typeof empresaAtiva>>["ativa"] = null;
  let carteira: Awaited<ReturnType<typeof carteiraDaEquipe>> = [];
  let foco: string | null = null;
  let logoAgencia: string | null = null;
  let iconeAgencia: string | null = null;
  const supabase = await criarClienteServidor();
  const contaNaoLidas = () =>
    supabase
      .from("notificacoes")
      .select("id", { count: "exact", head: true })
      .is("lida_em", null)
      .is("excluido_em", null);

  if (sessao.ativo?.cargo.tipo === "cliente") {
    // tudo em paralelo: cliente com mais de uma empresa escolhe qual ver; marca branca (logo da agência)
    const [empresaSel, logo, icone, nl, assinatura, acessos, aprovar] =
      await Promise.all([
        empresaAtiva(),
        logoDaAgencia(sessao.ativo.agencia.id),
        iconeDaAgencia(sessao.ativo.agencia.id),
        contaNaoLidas(),
        assinaturaDoPortal(),
        supabase
          .from("acessos_cliente")
          .select("id")
          .eq("pode_solicitar", true)
          .is("excluido_em", null)
          .limit(1),
        // só a empresa aberta no portal, igual à lista da tela Aprovações
        empresaAtiva().then(({ empresas: todas, ativa: aberta }) =>
          supabase
            .from("pecas")
            .select("id", { count: "exact", head: true })
            .match(todas.length > 1 && aberta ? { cliente_id: aberta.id } : {})
            .eq("status", "aprovacao_cliente")
            .is("excluido_em", null),
        ),
      ]);
    aguardandoAprovacao = aprovar.count ?? 0;
    podeSolicitar = (acessos.data?.length ?? 0) > 0;
    empresas = empresaSel.empresas;
    ativa = empresaSel.ativa;
    logoAgencia = logo;
    iconeAgencia = icone;
    naoLidas = nl.count ?? 0;
    temAssinatura = assinatura.estado === "disponivel";
  }
  if (sessao.ativo?.cargo.tipo === "equipe") {
    const agenciaId = sessao.ativo.agencia.id;
    const pessoaId = sessao.pessoa.id;
    // as quatro buscas não dependem uma da outra, só os serviços dependem dos contratados
    const [lista, nl, tour, carteiraEq, focoEq] = await Promise.all([
      (async () => {
        // só os serviços que algum cliente seu tem em contrato ativo
        const { data: contratados } = await supabase.rpc(
          "servicos_contratados",
        );
        const ids = ((contratados ?? []) as string[]).filter(Boolean);
        const { data } = await supabase
          .from("servicos")
          .select("id, nome, icone, cor")
          .eq("agencia_id", agenciaId)
          .eq("ativo", true)
          .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
          .is("excluido_em", null)
          .order("ordem")
          .order("nome");
        return data;
      })(),
      contaNaoLidas(),
      // pop-up do tour: só quem ainda está com ele pendente (o dono de agência nova)
      supabase
        .from("tours_guiados")
        .select("estado")
        .eq("pessoa_id", pessoaId)
        .eq("agencia_id", agenciaId)
        .maybeSingle(),
      carteiraDaEquipe(),
      clienteEmFoco(),
    ]);
    carteira = carteiraEq;
    foco = focoEq;
    servicos = (lista ?? []) as ServicoMenu[];
    naoLidas = nl.count ?? 0;
    mostrarTour = tour.data?.estado === "pendente";
  }

  return (
    <div className="app-shell flex min-h-dvh flex-col md:flex-row">
      <AplicaTema />
      <RastroDeTelas />
      {sessao.ativo?.cargo.tipo === "equipe" && <PresencaAtiva />}
      <TopoMobile
        equipe={sessao.ativo?.cargo.tipo === "equipe"}
        naoLidas={naoLidas}
        agencia={sessao.ativo?.agencia.nome}
        logoAgencia={logoAgencia}
      />
      <AppSidebar
        sessao={sessao}
        naoLidas={naoLidas}
        servicos={servicos}
        logoAgencia={logoAgencia}
        iconeAgencia={iconeAgencia}
        empresas={empresas}
        empresaAtivaId={ativa?.id}
        temAssinatura={temAssinatura}
        podeSolicitar={podeSolicitar}
        aguardandoAprovacao={aguardandoAprovacao}
        carteira={carteira}
        clienteFoco={foco}
      />
      {mostrarTour && sessao.ativo && (
        <TourPopup
          nome={sessao.pessoa.nome.split(" ")[0]}
          agencia={sessao.ativo.agencia.nome}
        />
      )}
      <main className="min-w-0 flex-1 px-4 pt-5 pb-28 md:px-9 md:py-7">
        {empresas.length > 1 && (
          <TrocaEmpresa
            empresas={empresas}
            ativaId={ativa?.id}
            className="mx-auto mb-4 max-w-[1200px] md:hidden"
          />
        )}
        <AvisoSairSemSalvar />
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6">
          {children}
        </div>
      </main>
      <BarraInferior
        equipe={sessao.ativo?.cargo.tipo === "equipe"}
        podeCriarPedido={temPermissao(
          sessao.ativo?.cargo.permissoes,
          "pedidos.criar",
        )}
        podeSolicitar
        naoLidas={naoLidas}
      />
    </div>
  );
}

function EsqueletoShell() {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row" aria-busy="true">
      <div className="h-16 border-b bg-sidebar md:h-dvh md:w-60 md:border-r md:border-b-0" />
      <div className="flex-1 px-5 py-7 md:px-9">
        <div className="h-6 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

/** A plataforma suspendeu a agência: ninguém dela entra até ser reativada. */
function AgenciaSuspensa({ agencia }: { agencia: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6 text-center shadow-xs">
        <h1 className="text-xl font-bold tracking-tight">Acesso suspenso</h1>
        <p className="text-sm text-muted-foreground">
          O acesso de {agencia} ao Vetor Flow está suspenso no momento. Fale com
          a Vetor Digital para saber como reativar.
        </p>
        <BotaoSair grande />
      </div>
    </main>
  );
}
