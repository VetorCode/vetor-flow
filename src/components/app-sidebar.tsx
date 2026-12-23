import {
  Activity,
  Bell,
  CalendarDays,
  CalendarRange,
  Building2,
  CheckSquare,
  Clapperboard,
  CircleHelp,
  FileBarChart2,
  FilePlus2,
  FileText,
  Signature,
  Users,
  Target,
  Video,
  ArrowRightLeft,
  LayoutGrid,
  ListChecks,
  Plus,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { Fragment } from "react";
import Link from "next/link";
import { Marca, MarcaDaAgencia } from "@/components/marca";
import { TrocaEmpresa } from "@/components/troca-empresa";
import type { Empresa } from "@/lib/empresa-ativa";
import { MenuLateral } from "@/components/menu-lateral";
import { NavLink } from "@/components/nav-link";
import { FocoCliente } from "@/components/foco-cliente";
import type { ClienteDaCarteira } from "@/lib/cliente-foco";
import { GrupoCrm } from "@/components/grupo-crm";
import { GrupoProducao } from "@/components/grupo-producao";
import { NavServico } from "@/components/nav-servico";
import type { ServicoMenu } from "@/lib/servicos";
import { trocarAgencia } from "@/app/(app)/actions";
import { SeletorTema } from "@/components/seletor-tema";
import type { Sessao } from "@/lib/sessao";
import { iniciais } from "@/lib/texto";
import { temPermissao } from "@/lib/permissoes";

/** Some quando o menu está só com ícones. */
const TXT = "group-data-[modo=icones]/menu:hidden";

type Item = {
  rotulo: string;
  href?: string;
  icone: React.ReactNode;
  selo?: number;
  /** Texto lido por leitor de tela junto do selo (padrão: "não lidas"). */
  seloRotulo?: string;
};

/** Itens marcados sem href entram nas próximas fases e aparecem desativados. */
function ItemMenu({ item }: { item: Item }) {
  const base =
    "relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm group-data-[modo=icones]/menu:justify-center";
  if (!item.href) {
    return (
      <span
        aria-disabled="true"
        title="Chega na fase 1"
        className={`${base} cursor-default text-muted-foreground/70`}
      >
        {item.icone}
        <span className={TXT}>{item.rotulo}</span>
      </span>
    );
  }
  return (
    <NavLink href={item.href} className={base} title={item.rotulo}>
      {item.icone}
      <span className={TXT}>{item.rotulo}</span>
      {item.selo ? (
        <span
          aria-label={`${item.selo} ${item.seloRotulo ?? "não lidas"}`}
          className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none font-semibold text-primary-foreground group-data-[modo=icones]/menu:absolute group-data-[modo=icones]/menu:top-0 group-data-[modo=icones]/menu:right-0 group-data-[modo=icones]/menu:ml-0"
        >
          {item.selo > 99 ? "99+" : item.selo}
        </span>
      ) : null}
    </NavLink>
  );
}

function SubItemCrm({
  href,
  rotulo,
  children,
}: {
  href: string;
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <NavLink
      href={href}
      title={rotulo}
      className="flex items-center gap-2.5 rounded-md py-1.5 pr-2.5 pl-6 text-[13px] group-data-[modo=icones]/menu:justify-center group-data-[modo=icones]/menu:px-2.5"
    >
      {children}
      <span className="truncate group-data-[modo=icones]/menu:hidden">
        {rotulo}
      </span>
    </NavLink>
  );
}

export function AppSidebar({
  sessao,
  naoLidas = 0,
  servicos = [],
  logoAgencia = null,
  iconeAgencia = null,
  empresas = [],
  empresaAtivaId,
  temAssinatura = false,
  podeSolicitar = false,
  aguardandoAprovacao = 0,
  carteira = [],
  clienteFoco = null,
}: {
  sessao: Sessao;
  naoLidas?: number;
  servicos?: ServicoMenu[];
  /** Portal do cliente: logo da agência (marca branca). */
  logoAgencia?: string | null;
  /** Portal do cliente: ícone da agência para o menu recolhido. */
  iconeAgencia?: string | null;
  /** Cliente com mais de uma empresa: lista e a que está aberta. */
  empresas?: Empresa[];
  empresaAtivaId?: string;
  temAssinatura?: boolean;
  /** Equipe: clientes da carteira e o que está em foco. */
  /** Cliente: tem acesso para solicitar pedidos pelo portal. */
  podeSolicitar?: boolean;
  /** Portal: peças esperando a aprovação do cliente (selo no menu Aprovações). */
  aguardandoAprovacao?: number;
  carteira?: ClienteDaCarteira[];
  clienteFoco?: string | null;
}) {
  const { pessoa, ativo, vinculos, adminPlataforma } = sessao;
  const equipe = ativo?.cargo.tipo === "equipe";
  const gerencia =
    temPermissao(ativo?.cargo.permissoes, "membros.gerenciar") ||
    temPermissao(ativo?.cargo.permissoes, "configuracoes.editar");

  const podeCriarPedido = temPermissao(
    ativo?.cargo.permissoes,
    "pedidos.criar",
  );
  const podeTriar = temPermissao(ativo?.cargo.permissoes, "pedidos.triar");
  const verContratos = temPermissao(ativo?.cargo.permissoes, "contratos.ver");
  const verPropostas = temPermissao(
    ativo?.cargo.permissoes,
    "propostas.editar",
  );
  const verRelatorios =
    temPermissao(ativo?.cargo.permissoes, "relatorios.ver") ||
    temPermissao(ativo?.cargo.permissoes, "clientes.editar");

  const trabalho: Item[] = [
    {
      rotulo: "Painel",
      href: "/painel",
      icone: <LayoutGrid className="size-4" />,
    },
    {
      rotulo: "Minha semana",
      href: "/minha-semana",
      icone: <CheckSquare className="size-4" />,
    },
    {
      rotulo: "Notificações",
      href: "/notificacoes",
      icone: <Bell className="size-4" />,
      selo: naoLidas,
    },
    {
      rotulo: "Pedidos",
      href: "/pedidos",
      icone: <ListChecks className="size-4" />,
    },
    {
      rotulo: "Produção",
      href: "/producao",
      icone: <CalendarDays className="size-4" />,
    },
    ...(equipe
      ? [
          {
            rotulo: "Reuniões",
            href: "/reunioes",
            icone: <Video className="size-4" />,
          },
          {
            rotulo: "Passagens",
            href: "/passagens",
            icone: <ArrowRightLeft className="size-4" />,
          },
          {
            rotulo: "Planejamento",
            href: "/planejamento",
            icone: <CalendarRange className="size-4" />,
          },
        ]
      : []),
    ...(equipe && (podeCriarPedido || podeTriar)
      ? [
          {
            rotulo: "Diárias",
            href: "/diarias",
            icone: <Clapperboard className="size-4" />,
          },
        ]
      : []),
  ];
  const gestao: Item[] = [
    ...(temPermissao(ativo?.cargo.permissoes, "clientes.editar")
      ? [
          {
            rotulo: "Vetor Pulse",
            href: "/pulse",
            icone: <Activity className="size-4" />,
          },
        ]
      : []),
    {
      rotulo: "Clientes",
      href: "/clientes",
      icone: <Building2 className="size-4" />,
    },
    ...(equipe
      ? [
          {
            rotulo: "Equipe",
            href: "/equipe",
            icone: <Users className="size-4" />,
          },
        ]
      : []),
    ...(verContratos
      ? [
          {
            rotulo: "Contratos",
            href: "/contratos",
            icone: <FileText className="size-4" />,
          },
        ]
      : [{ rotulo: "Contratos", icone: <FileText className="size-4" /> }]),
    ...(equipe && verPropostas
      ? [
          {
            rotulo: "CRM",
            href: "/crm",
            icone: <Target className="size-4" />,
          },
        ]
      : []),
    ...(verRelatorios
      ? [
          {
            rotulo: "Relatórios",
            href: "/relatorios",
            icone: <FileBarChart2 className="size-4" />,
          },
        ]
      : []),
    ...(gerencia
      ? [
          {
            rotulo: "Configurações",
            href: "/configuracoes",
            icone: <Settings className="size-4" />,
          },
        ]
      : []),
    ...(adminPlataforma
      ? [
          {
            rotulo: "Plataforma",
            href: "/plataforma",
            icone: <ShieldCheck className="size-4" />,
          },
        ]
      : []),
  ];

  return (
    <MenuLateral
      simbolo={
        !equipe && ativo ? (
          <span
            key="simbolo-agencia"
            className="flex size-9 items-center justify-center overflow-hidden rounded-md bg-muted text-sm font-bold"
            title={ativo.agencia.nome}
          >
            {iconeAgencia || logoAgencia ? (
              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
              <img
                src={(iconeAgencia ?? logoAgencia) as string}
                alt={ativo.agencia.nome}
                className="size-full object-contain"
              />
            ) : (
              ativo.agencia.nome.charAt(0).toUpperCase()
            )}
          </span>
        ) : undefined
      }
      marca={
        !equipe && ativo ? (
          <MarcaDaAgencia nome={ativo.agencia.nome} logo={logoAgencia} />
        ) : (
          <Marca />
        )
      }
    >
      {!equipe && empresas.length > 1 && (
        <TrocaEmpresa
          empresas={empresas}
          ativaId={empresaAtivaId}
          className={`px-1.5 ${TXT}`}
        />
      )}
      {!equipe && podeSolicitar && (
        <Link
          href="/portal/pedidos/novo"
          title="Novo pedido"
          className="flex h-10 items-center justify-center gap-2 rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="size-4" />
          <span className={TXT}>Novo pedido</span>
        </Link>
      )}
      {equipe && podeCriarPedido && (
        <Link
          href="/pedidos/novo"
          title="Novo pedido"
          className="flex h-10 items-center justify-center gap-2 rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="size-4" />
          <span className={TXT}>Novo pedido</span>
        </Link>
      )}
      {equipe && <FocoCliente clientes={carteira} emFoco={clienteFoco} />}

      {equipe && (
        <nav aria-label="Principal" className="flex flex-col gap-0.5">
          <div
            className={`px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase ${TXT}`}
          >
            Trabalho
          </div>
          {trabalho.map((i) => (
            <Fragment key={i.rotulo}>
              {i.rotulo === "Produção" && servicos.length > 0 ? (
                <GrupoProducao
                  item={<ItemMenu item={i} />}
                  servicos={servicos.map((sv) => (
                    <NavServico
                      key={sv.id}
                      id={sv.id}
                      nome={sv.nome}
                      icone={sv.icone}
                      cor={sv.cor}
                    />
                  ))}
                />
              ) : (
                <ItemMenu item={i} />
              )}
            </Fragment>
          ))}
          <div
            className={`px-2.5 pt-3.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase ${TXT}`}
          >
            Gestão
          </div>
          {gestao.map((i) =>
            i.rotulo === "CRM" ? (
              <GrupoCrm
                key={i.rotulo}
                item={<ItemMenu item={i} />}
                filhos={
                  <>
                    <SubItemCrm href="/leads" rotulo="Leads">
                      <Target className="size-3.5" />
                    </SubItemCrm>
                    <SubItemCrm href="/propostas" rotulo="Propostas">
                      <FilePlus2 className="size-3.5" />
                    </SubItemCrm>
                  </>
                }
              />
            ) : (
              <ItemMenu key={i.rotulo} item={i} />
            ),
          )}
          <ItemMenu
            item={{
              rotulo: "Ajuda",
              href: "/ajuda",
              icone: <CircleHelp className="size-4" />,
            }}
          />
          <SeletorTema className="group-data-[modo=icones]/menu:hidden" />
          <SeletorTema
            soIcone
            className="hidden justify-center px-0 group-data-[modo=icones]/menu:flex"
          />
        </nav>
      )}

      {!equipe && ativo && (
        <nav aria-label="Portal" className="flex flex-col gap-0.5">
          <ItemMenu
            item={{
              rotulo: "Painel",
              href: "/portal/painel",
              icone: <LayoutGrid className="size-4" />,
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Aprovações",
              href: "/",
              icone: <CheckSquare className="size-4" />,
              selo: aguardandoAprovacao,
              seloRotulo: "aguardando aprovação",
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Notificações",
              href: "/notificacoes",
              icone: <Bell className="size-4" />,
              selo: naoLidas,
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Pedidos",
              href: "/portal/pedidos",
              icone: <ListChecks className="size-4" />,
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Publicações",
              href: "/portal/producao",
              icone: <CalendarDays className="size-4" />,
            }}
          />
          {temAssinatura && (
            <ItemMenu
              item={{
                rotulo: "Assinatura de e-mail",
                href: "/portal/assinatura",
                icone: <Signature className="size-4" />,
              }}
            />
          )}
          <ItemMenu
            item={{
              rotulo: "Planejamento",
              href: "/portal/planejamento",
              icone: <CalendarRange className="size-4" />,
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Relatórios",
              href: "/relatorios",
              icone: <FileBarChart2 className="size-4" />,
            }}
          />
          <ItemMenu
            item={{
              rotulo: "Ajuda",
              href: "/ajuda",
              icone: <CircleHelp className="size-4" />,
            }}
          />
          <SeletorTema className="group-data-[modo=icones]/menu:hidden" />
          <SeletorTema
            soIcone
            className="hidden justify-center px-0 group-data-[modo=icones]/menu:flex"
          />
        </nav>
      )}

      <div className="mt-auto flex flex-col gap-3 border-t pt-3">
        {vinculos.length > 1 && (
          <form
            action={trocarAgencia}
            className={`flex flex-col gap-1.5 px-1.5 ${TXT}`}
          >
            <label
              htmlFor="agencia"
              className="text-xs font-medium text-muted-foreground"
            >
              Agência
            </label>
            <div className="flex gap-1.5">
              <select
                id="agencia"
                name="agencia"
                defaultValue={ativo?.agencia.id}
                className="h-9 min-w-0 flex-1 rounded-md border bg-card px-2 text-sm"
              >
                {vinculos.map((v) => (
                  <option key={v.agencia.id} value={v.agencia.id}>
                    {v.agencia.nome}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-9 rounded-md border bg-card px-2.5 text-sm font-medium hover:bg-muted"
              >
                Trocar
              </button>
            </div>
          </form>
        )}

        <div className="flex items-start gap-2.5 px-1.5 group-data-[modo=icones]/menu:flex-col group-data-[modo=icones]/menu:items-center group-data-[modo=icones]/menu:px-0">
          <Link
            href="/minha-conta/dados"
            aria-label="Meu perfil"
            title="Meu perfil"
            className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-[13px] font-semibold text-blue-700"
          >
            {pessoa.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
              <img
                src={pessoa.avatarUrl}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              iniciais(pessoa.nome)
            )}
          </Link>
          <div className={`min-w-0 flex-1 ${TXT}`}>
            <div className="text-[13px] leading-snug font-semibold break-words">
              {pessoa.nome}
            </div>
            <div className="text-xs leading-snug break-words text-muted-foreground">
              {ativo ? ativo.cargo.nome : pessoa.email}
            </div>
            {ativo && (
              <div className="text-xs leading-snug break-words text-muted-foreground">
                {ativo.agencia.nome}
              </div>
            )}
          </div>
          <Link
            href="/minha-conta"
            aria-label="Minha conta"
            title="Minha conta: dados, notificações, senha e sair"
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Settings className="size-4" />
          </Link>
        </div>
      </div>
    </MenuLateral>
  );
}
