import { aparenciaDoServico, type ServicoMenu } from "@/lib/servicos";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  CalendarRange,
  Clapperboard,
  Building2,
  CircleHelp,
  FileBarChart2,
  FilePlus2,
  Target,
  FileText,
  Settings,
  ShieldCheck,
  Signature,
  UserCog,
} from "lucide-react";
import { BotaoSair } from "@/components/botao-sair";
import { InstalarApp } from "@/components/instalar-app";
import { SeletorTema } from "@/components/seletor-tema";
import { trocarAgencia } from "@/app/(app)/actions";
import { obterSessao } from "@/lib/sessao";
import { assinaturaDoPortal } from "@/lib/assinatura-portal";
import { temPermissao } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mais" };

const botao =
  "flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-center text-sm font-medium active:bg-muted";

export default async function MaisPage() {
  const { pessoa, ativo, vinculos, adminPlataforma } = await obterSessao();
  const equipe = ativo?.cargo.tipo === "equipe";
  const permissoes = ativo?.cargo.permissoes;
  const gerencia =
    temPermissao(permissoes, "membros.gerenciar") ||
    temPermissao(permissoes, "configuracoes.editar");

  let naoLidas = 0;
  let temAssinatura = false;
  let servicos: ServicoMenu[] = [];
  if (ativo && !equipe) {
    const supabase = await criarClienteServidor();
    const [{ count }, assinatura] = await Promise.all([
      supabase
        .from("notificacoes")
        .select("id", { count: "exact", head: true })
        .is("lida_em", null)
        .is("excluido_em", null),
      assinaturaDoPortal(),
    ]);
    naoLidas = count ?? 0;
    temAssinatura = assinatura.estado === "disponivel";
  }
  if (equipe && ativo) {
    const supabase = await criarClienteServidor();
    const { data: contratados } = await supabase.rpc("servicos_contratados");
    const ids = ((contratados ?? []) as string[]).filter(Boolean);
    const { data: lista } = await supabase
      .from("servicos")
      .select("id, nome, icone, cor")
      .eq("agencia_id", ativo.agencia.id)
      .eq("ativo", true)
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
      .is("excluido_em", null)
      .order("ordem")
      .order("nome");
    servicos = (lista ?? []) as ServicoMenu[];
    const { count } = await supabase
      .from("notificacoes")
      .select("id", { count: "exact", head: true })
      .is("lida_em", null)
      .is("excluido_em", null);
    naoLidas = count ?? 0;
  }

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Mais</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {pessoa.nome}
          {ativo ? ` · ${ativo.cargo.nome} em ${ativo.agencia.nome}` : ""}
        </p>
      </header>

      <div className="rounded-xl border bg-card">
        <SeletorTema />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {temAssinatura && (
          <Link href="/portal/assinatura" className={botao}>
            <Signature className="size-6" aria-hidden="true" /> Assinatura de
            e-mail
          </Link>
        )}
        {ativo && (
          <Link href="/notificacoes" className={botao}>
            <span className="relative">
              <Bell className="size-6" aria-hidden="true" />
              {naoLidas ? (
                <span className="absolute -top-1.5 -right-3 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground">
                  {naoLidas}
                </span>
              ) : null}
            </span>
            Notificações
          </Link>
        )}
        {equipe && (
          <Link href="/clientes" className={botao}>
            <Building2 className="size-6" aria-hidden="true" /> Clientes
          </Link>
        )}
        {equipe && temPermissao(permissoes, "contratos.ver") && (
          <Link href="/contratos" className={botao}>
            <FileText className="size-6" aria-hidden="true" /> Contratos
          </Link>
        )}
        {equipe && temPermissao(permissoes, "propostas.editar") && (
          <>
            <Link href="/crm" className={botao}>
              <Target className="size-6" aria-hidden="true" /> CRM
            </Link>
            <Link href="/leads" className={botao}>
              <Target className="size-6" aria-hidden="true" /> Leads
            </Link>
            <Link href="/propostas" className={botao}>
              <FilePlus2 className="size-6" aria-hidden="true" /> Propostas
            </Link>
          </>
        )}
        {(!equipe ||
          temPermissao(permissoes, "relatorios.ver") ||
          temPermissao(permissoes, "clientes.editar")) && (
          <Link href="/relatorios" className={botao}>
            <FileBarChart2 className="size-6" aria-hidden="true" /> Relatórios
          </Link>
        )}
        {equipe && gerencia && (
          <Link href="/configuracoes" className={botao}>
            <Settings className="size-6" aria-hidden="true" /> Configurações
          </Link>
        )}
        {equipe && (
          <Link href="/planejamento" className={botao}>
            <CalendarRange className="size-6" aria-hidden="true" /> Planejamento
          </Link>
        )}
        {equipe &&
          (temPermissao(permissoes, "pedidos.criar") ||
            temPermissao(permissoes, "pedidos.triar")) && (
            <Link href="/diarias" className={botao}>
              <Clapperboard className="size-6" aria-hidden="true" /> Diárias
            </Link>
          )}
        {adminPlataforma && (
          <Link href="/plataforma" className={botao}>
            <ShieldCheck className="size-6" aria-hidden="true" /> Plataforma
          </Link>
        )}
        <Link href="/minha-conta" className={botao}>
          <UserCog className="size-6" aria-hidden="true" /> Minha conta
        </Link>
        <Link href="/ajuda" className={botao}>
          <CircleHelp className="size-6" aria-hidden="true" /> Ajuda
        </Link>
      </div>

      {servicos.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">
            Produção por tipo de demanda
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {servicos.map((sv) => {
              const { Icone, cor } = aparenciaDoServico(
                sv.nome,
                sv.icone,
                sv.cor,
              );
              return (
                <Link
                  key={sv.id}
                  href={`/producao?servico=${sv.id}`}
                  className="flex min-h-14 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-medium active:bg-muted"
                >
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: `${cor}1f`, color: cor }}
                  >
                    <Icone className="size-4" aria-hidden="true" />
                  </span>
                  {sv.nome}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {vinculos.length > 1 && (
        <form
          action={trocarAgencia}
          className="flex flex-col gap-2 rounded-xl border bg-card p-4"
        >
          <label htmlFor="agencia-mais" className="text-sm font-medium">
            Agência
          </label>
          <div className="flex gap-2">
            <select
              id="agencia-mais"
              name="agencia"
              defaultValue={ativo?.agencia.id}
              className="h-11 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
            >
              {vinculos.map((v) => (
                <option key={v.agencia.id} value={v.agencia.id}>
                  {v.agencia.nome}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-11 rounded-md border px-4 text-sm font-medium active:bg-muted"
            >
              Trocar
            </button>
          </div>
        </form>
      )}

      <InstalarApp />

      <BotaoSair grande />
    </>
  );
}
