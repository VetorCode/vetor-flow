import {
  Bell,
  CalendarDays,
  Building2,
  CheckSquare,
  FileText,
  LayoutGrid,
  KeyRound,
  ListChecks,
  LogOut,
  Plus,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { Marca } from "@/components/marca";
import { NavLink } from "@/components/nav-link";
import { sair } from "@/app/login/actions";
import { trocarAgencia } from "@/app/(app)/actions";
import type { Sessao } from "@/lib/sessao";
import { iniciais } from "@/lib/texto";
import { temPermissao } from "@/lib/permissoes";

type Item = { rotulo: string; href?: string; icone: React.ReactNode; selo?: number };

/** Itens marcados sem href entram nas próximas fases e aparecem desativados. */
function ItemMenu({ item }: { item: Item }) {
  const base = "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm";
  if (!item.href) {
    return (
      <span aria-disabled="true" title="Chega na fase 1" className={`${base} cursor-default text-muted-foreground/70`}>
        {item.icone}
        {item.rotulo}
      </span>
    );
  }
  return (
    <NavLink href={item.href} className={base}>
      {item.icone}
      {item.rotulo}
      {item.selo ? (
        <span
          aria-label={`${item.selo} não lidas`}
          className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none font-semibold text-primary-foreground"
        >
          {item.selo > 99 ? "99+" : item.selo}
        </span>
      ) : null}
    </NavLink>
  );
}

export function AppSidebar({ sessao, naoLidas = 0 }: { sessao: Sessao; naoLidas?: number }) {
  const { pessoa, ativo, vinculos } = sessao;
  const equipe = ativo?.cargo.tipo === "equipe";
  const gerencia = temPermissao(ativo?.cargo.permissoes, "membros.gerenciar") ||
    temPermissao(ativo?.cargo.permissoes, "configuracoes.editar");

  const podeCriarPedido = temPermissao(ativo?.cargo.permissoes, "pedidos.criar");
  const verContratos = temPermissao(ativo?.cargo.permissoes, "contratos.ver");

  const trabalho: Item[] = [
    { rotulo: "Minha semana", href: "/", icone: <CheckSquare className="size-4" /> },
    { rotulo: "Notificações", href: "/notificacoes", icone: <Bell className="size-4" />, selo: naoLidas },
    { rotulo: "Painel", href: "/painel", icone: <LayoutGrid className="size-4" /> },
    { rotulo: "Pedidos", href: "/pedidos", icone: <ListChecks className="size-4" /> },
    { rotulo: "Produção", href: "/producao", icone: <CalendarDays className="size-4" /> },
  ];
  const gestao: Item[] = [
    { rotulo: "Clientes", href: "/clientes", icone: <Building2 className="size-4" /> },
    ...(verContratos
      ? [{ rotulo: "Contratos", href: "/contratos", icone: <FileText className="size-4" /> }]
      : [{ rotulo: "Contratos", icone: <FileText className="size-4" /> }]),
    ...(gerencia ? [{ rotulo: "Configurações", href: "/configuracoes", icone: <Settings className="size-4" /> }] : []),
  ];

  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 border-b bg-sidebar px-3.5 py-5 md:sticky md:top-0 md:h-dvh md:w-60 md:border-r md:border-b-0">
      <div className="px-1.5">
        <Marca />
      </div>

      {equipe && podeCriarPedido && (
        <Link
          href="/pedidos/novo"
          className="flex h-10 items-center justify-center gap-2 rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="size-4" />
          Novo pedido
        </Link>
      )}

      {equipe && (
        <nav aria-label="Principal" className="flex flex-col gap-0.5">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Trabalho</div>
          {trabalho.map((i) => (
            <ItemMenu key={i.rotulo} item={i} />
          ))}
          <div className="px-2.5 pt-3.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Gestão</div>
          {gestao.map((i) => (
            <ItemMenu key={i.rotulo} item={i} />
          ))}
        </nav>
      )}

      {!equipe && ativo && (
        <nav aria-label="Portal" className="flex flex-col gap-0.5">
          <NavLink href="/" className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm">
            <CheckSquare className="size-4" />
            Aprovações
          </NavLink>
        </nav>
      )}

      <div className="mt-auto flex flex-col gap-3 border-t pt-3">
        {vinculos.length > 1 && (
          <form action={trocarAgencia} className="flex flex-col gap-1.5 px-1.5">
            <label htmlFor="agencia" className="text-xs font-medium text-muted-foreground">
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
              <button type="submit" className="h-9 rounded-md border bg-card px-2.5 text-sm font-medium hover:bg-muted">
                Trocar
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center gap-2.5 px-1.5">
          <Link
            href="/conta/perfil"
            aria-label="Meu perfil"
            title="Meu perfil"
            className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-[13px] font-semibold text-blue-700"
          >
            {pessoa.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
              <img src={pessoa.avatarUrl} alt="" className="size-full object-cover" />
            ) : (
              iniciais(pessoa.nome)
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold">{pessoa.nome}</div>
            <div className="truncate text-xs text-muted-foreground">
              {ativo ? `${ativo.cargo.nome} · ${ativo.agencia.nome}` : pessoa.email}
            </div>
          </div>
          <Link
            href="/conta/senha"
            aria-label="Definir senha"
            title="Definir senha"
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <KeyRound className="size-4" />
          </Link>
          <form action={sair}>
            <button
              type="submit"
              aria-label="Sair"
              title="Sair"
              className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
