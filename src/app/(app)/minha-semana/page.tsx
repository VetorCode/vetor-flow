import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dataBr } from "@/lib/contratos";
import { hojeIso, situacaoDoPrazo } from "@/lib/pedidos";
import {
  agruparSemana,
  TITULO_GRUPO_SEMANA,
  type GrupoSemana,
} from "@/lib/minha-semana";
import { temPermissao } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import {
  concluirTarefa,
  definirPrazoTarefa,
  excluirTarefa,
} from "@/app/(app)/pedidos/actions";
import { MenuTarefa } from "@/components/menu-tarefa";
import { InicioPortal } from "@/app/(app)/portal/inicio";

async function AvisoSenha() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("preciso_definir_senha");
  if (!data) return null;
  return (
    <Link
      href="/conta/senha"
      className="flex items-center gap-3 rounded-xl border border-primary/30 bg-accent px-4 py-3 text-sm text-accent-foreground hover:bg-accent/70"
    >
      <KeyRound className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">
        <strong>Crie sua senha.</strong> Você entrou pelo link do e-mail. Com
        uma senha, você entra direto da próxima vez.
      </span>
      <span className="font-semibold">Criar senha</span>
    </Link>
  );
}

export const metadata: Metadata = { title: "Minha semana" };

function saudacao(hora: number) {
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

const TEXTO_ABRIR: Record<string, string> = {
  triagem: "Triar",
  briefing: "Preencher briefing",
  conteudo: "Escrever conteúdo",
  arquivo: "Enviar arquivo",
};

type TarefaMinha = {
  id: string;
  peca_id: string | null;
  titulo: string;
  tipo: string;
  entrega: string;
  prazo: string | null;
  motivo_devolucao: string | null;
};

/** Resumo e lista de tarefas em andamento que são minhas (atribuídas a mim ou do meu cargo, sem dono). */
async function MinhasTarefas() {
  const { pessoa, ativo } = await obterSessao();
  if (!ativo) return null;
  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  let consultaTarefas = supabase
    .from("tarefas")
    .select(
      "id, peca_id, titulo, tipo, entrega, prazo, pessoa_id, cargo_id, motivo_devolucao",
    )
    .eq("agencia_id", ativo.agencia.id)
    .eq("status", "em_andamento")
    .is("excluido_em", null)
    .neq("tipo", "aprovacao_cliente")
    .or(
      `pessoa_id.eq.${pessoa.id},and(pessoa_id.is.null,cargo_id.in.(${ativo.cargoIds.join(",")}))`,
    )
    .order("prazo", { nullsFirst: false })
    .limit(100);
  if (foco) consultaTarefas = consultaTarefas.eq("cliente_id", foco);
  const { data } = await consultaTarefas;
  const tarefas = (data ?? []) as TarefaMinha[];

  // pedidos esperando triagem viram tarefa do atendimento: os meus, e os sem dono se eu posso triar
  const { data: paraTriar } = temPermissao(
    ativo.cargo.permissoes,
    "pedidos.triar",
  )
    ? await supabase
        .from("pedidos")
        .select("id, numero, titulo, cliente_id, prazo_triagem")
        .eq("agencia_id", ativo.agencia.id)
        .eq("estado", "triagem")
        .is("excluido_em", null)
        .match(foco ? { cliente_id: foco } : {})
        .or(
          `triagem_responsavel_id.eq.${pessoa.id},triagem_responsavel_id.is.null`,
        )
        .order("prazo_triagem", { nullsFirst: false })
        .limit(50)
    : { data: [] };

  const { data: pecas } = tarefas.length
    ? await supabase
        .from("pecas")
        .select("id, titulo, pedido_id")
        .in(
          "id",
          tarefas.map((t) => t.peca_id),
        )
    : { data: [] };
  const { data: pedidos } = pecas?.length
    ? await supabase
        .from("pedidos")
        .select("id, numero, titulo, cliente_id")
        .in(
          "id",
          pecas.map((p) => p.pedido_id),
        )
    : { data: [] };
  const idsClientes = [
    ...(pedidos ?? []).map((p) => p.cliente_id),
    ...(paraTriar ?? []).map((p) => p.cliente_id),
  ];
  const { data: clientes } = idsClientes.length
    ? await supabase.from("clientes").select("id, nome").in("id", idsClientes)
    : { data: [] };
  const { count: esperando } = await supabase
    .from("pecas")
    .select("id", { count: "exact", head: true })
    .eq("agencia_id", ativo.agencia.id)
    .eq("status", "aprovacao_cliente");

  const hoje = hojeIso();
  const comContexto = tarefas.map((t) => {
    const peca = pecas?.find((p) => p.id === t.peca_id);
    const pedido = pedidos?.find((p) => p.id === peca?.pedido_id);
    return {
      ...t,
      situacao: situacaoDoPrazo(t.prazo, hoje),
      peca: peca?.titulo as string | undefined,
      pedidoId: pedido?.id as string | undefined,
      pedido: pedido ? `#${pedido.numero} ${pedido.titulo}` : "",
      cliente: clientes?.find((c) => c.id === pedido?.cliente_id)?.nome as
        string | undefined,
    };
  });
  const triagens = (paraTriar ?? []).map((p) => ({
    id: p.id as string,
    peca_id: null as string | null,
    titulo: "Triar pedido",
    tipo: "triagem",
    entrega: "triagem",
    prazo: p.prazo_triagem as string | null,
    motivo_devolucao: null as string | null,
    situacao: situacaoDoPrazo(p.prazo_triagem as string | null, hoje),
    peca: undefined as string | undefined,
    pedidoId: p.id as string | undefined,
    pedido: `#${p.numero} ${p.titulo}`,
    cliente: clientes?.find((c) => c.id === p.cliente_id)?.nome as
      string | undefined,
  }));
  const todas = [...triagens, ...comContexto];
  const porGrupo = agruparSemana(todas);
  const atrasadas = [
    ...porGrupo.cliente.filter((t) => t.situacao === "atrasada"),
    ...porGrupo.atrasadas,
  ];
  const paraHoje = [
    ...porGrupo.cliente.filter((t) => t.situacao === "hoje"),
    ...porGrupo.hoje,
  ];

  const resumo = [
    {
      rotulo: "Atrasadas",
      valor: atrasadas.length,
      cor: atrasadas.length ? "text-destructive" : "",
    },
    { rotulo: "Para hoje", valor: paraHoje.length, cor: "" },
    {
      rotulo: "Esperando o cliente",
      valor: esperando ?? 0,
      cor: esperando ? "text-warning" : "",
    },
    { rotulo: "Menções novas", valor: 0, cor: "" },
  ];
  const grupos = (["cliente", "atrasadas", "hoje", "no_prazo"] as GrupoSemana[])
    .map((g) => ({
      chave: g,
      titulo: TITULO_GRUPO_SEMANA[g],
      itens: porGrupo[g],
    }))
    .filter((g) => g.itens.length);

  return (
    <>
      <section
        aria-label="Resumo"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {resumo.map((r) => (
          <div key={r.rotulo} className="rounded-xl border bg-card p-4">
            <div className="text-[13px] text-muted-foreground">{r.rotulo}</div>
            <div className={`mt-1.5 text-[28px] font-bold ${r.cor}`}>
              {r.valor}
            </div>
          </div>
        ))}
      </section>

      <section
        aria-labelledby="t-tarefas"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <h2
          id="t-tarefas"
          className="border-b px-5 py-3.5 text-base font-semibold"
        >
          Minhas tarefas
        </h2>
        {!grupos.length && (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            Nada para você agora. As tarefas aparecem aqui quando chega a sua
            vez em uma peça.
          </p>
        )}
        {grupos.map((g) => (
          <div key={g.titulo}>
            <h3
              className={cn(
                "px-5 py-2 text-xs font-semibold tracking-wide uppercase",
                g.chave === "cliente"
                  ? "bg-orange-50 text-orange-900"
                  : "bg-muted/40 text-muted-foreground",
              )}
            >
              {g.titulo} ({g.itens.length})
            </h3>
            <ul>
              {g.itens.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-5 py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="font-medium">
                      {t.titulo}{" "}
                      {t.peca && (
                        <span className="font-normal text-muted-foreground">
                          · {t.peca}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {t.pedidoId ? (
                        <Link
                          href={`/pedidos/${t.pedidoId}`}
                          className="hover:underline"
                        >
                          {t.pedido}
                        </Link>
                      ) : (
                        t.pedido
                      )}
                      {t.cliente && ` · ${t.cliente}`}
                    </div>
                    {t.motivo_devolucao && (
                      <p className="mt-1 rounded-md bg-orange-50 px-2 py-1 text-xs text-orange-800">
                        <strong>Devolvida:</strong> {t.motivo_devolucao}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-xs",
                      t.situacao === "atrasada"
                        ? "font-semibold text-destructive"
                        : t.situacao === "hoje"
                          ? "font-semibold text-amber-800"
                          : "text-muted-foreground",
                    )}
                  >
                    {t.prazo ? dataBr(t.prazo) : "sem prazo"}
                  </span>
                  {t.pedidoId && (
                    <div className="flex items-center gap-1.5">
                      {/* etapa com entrega (briefing, conteúdo, arquivo) ou aprovação: abre a peça, não conclui com um clique */}
                      {t.entrega !== "nenhuma" ||
                      t.tipo === "aprovacao_interna" ? (
                        <Link
                          href={
                            t.peca_id
                              ? `/pedidos/${t.pedidoId}?peca=${t.peca_id}&etapa=${t.id}`
                              : `/pedidos/${t.pedidoId}`
                          }
                          className="inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-muted"
                        >
                          {TEXTO_ABRIR[t.entrega] ??
                            (t.tipo === "aprovacao_interna"
                              ? "Revisar"
                              : "Abrir")}
                        </Link>
                      ) : (
                        <FormAcao acao={concluirTarefa}>
                          <input
                            type="hidden"
                            name="pedido_id"
                            value={t.pedidoId}
                          />
                          <input type="hidden" name="id" value={t.id} />
                          <BotaoEnviar variante="outline" className="h-8">
                            Concluir
                          </BotaoEnviar>
                        </FormAcao>
                      )}
                    </div>
                  )}
                  {t.pedidoId && t.tipo !== "triagem" && (
                    <MenuTarefa
                      pedidoId={t.pedidoId}
                      pecaId={t.peca_id}
                      tarefaId={t.id}
                      titulo={t.titulo}
                      prazo={t.prazo}
                      podePrazo={
                        temPermissao(
                          ativo.cargo.permissoes,
                          "configuracoes.editar",
                        ) ||
                        temPermissao(ativo.cargo.permissoes, "pedidos.triar")
                      }
                      podeExcluir={temPermissao(
                        ativo.cargo.permissoes,
                        "configuracoes.editar",
                      )}
                      definirPrazo={definirPrazoTarefa}
                      excluir={excluirTarefa}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  );
}

export default async function MinhaSemana() {
  const { pessoa, ativo } = await obterSessao();
  const agora = new Date();
  const hora = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(agora),
  );
  const data = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  }).format(agora);
  const primeiroNome = pessoa.nome.split(" ")[0];

  if (ativo?.cargo.tipo === "cliente") {
    const { empresas, ativa } = await empresaAtiva();
    return (
      <>
        <AvisoSenha />
        <header>
          <p className="mb-1 text-[13px] text-muted-foreground first-letter:uppercase">
            {data}
          </p>
          <h1 className="text-[26px] font-bold tracking-tight">
            Olá, {primeiroNome}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe os pedidos de {ativo.agencia.nome}
            {empresas.length > 1 && ativa ? ` para ${ativa.nome}` : ""} e aprove
            as peças por aqui.
          </p>
        </header>
        <InicioPortal empresaId={empresas.length > 1 ? ativa?.id : undefined} />
      </>
    );
  }

  return (
    <>
      <AvisoSenha />
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground first-letter:uppercase">
          {data}
        </p>
        <h1 className="text-[26px] font-bold tracking-tight">
          {saudacao(hora)}, {primeiroNome}
        </h1>
      </header>

      <MinhasTarefas />
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <Card className="lg:flex-1">
          <CardHeader>
            <CardTitle>Seu acesso</CardTitle>
            <CardDescription>
              {ativo ? (
                <>
                  {ativo.cargo.nome} em{" "}
                  <strong className="text-foreground">
                    {ativo.agencia.nome}
                  </strong>
                  .{" "}
                  {ativo.cargo.permissoes.length
                    ? `${ativo.cargo.permissoes.length} permissões no cargo.`
                    : "Seu cargo conclui as tarefas da sua função."}
                </>
              ) : (
                "Nenhuma agência ativa."
              )}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </>
  );
}
