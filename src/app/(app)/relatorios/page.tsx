import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { Download, FileBarChart2, RefreshCw } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { PainelRelatorio } from "@/components/relatorio/painel-relatorio";
import {
  COMPETENCIA,
  mesAnterior,
  rotuloDoMes,
  ultimosMeses,
  type Relatorio,
} from "@/lib/relatorio";
import { carregarIdentidade } from "@/lib/relatorio/identidade";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { fecharRelatorio } from "./actions";
import { Recorrencia, type Agendamento } from "./recorrencia";

export const metadata: Metadata = { title: "Relatórios" };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const botaoLink =
  "inline-flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted";

function hojeEmSaoPaulo() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
}

export default async function RelatoriosPage({
  searchParams,
}: PageProps<"/relatorios">) {
  const sp = await searchParams;
  const { ativo } = await obterSessao();
  const equipe = ativo?.cargo.tipo === "equipe";
  const supabase = await criarClienteServidor();

  // clientes que a pessoa pode ver no relatório
  let clientes: { id: string; nome: string }[] = [];
  if (equipe) {
    const { data } = await supabase
      .from("clientes")
      .select("id, nome")
      .is("excluido_em", null)
      .order("nome");
    clientes = data ?? [];
  } else {
    const { data: acessos } = await supabase
      .from("acessos_cliente")
      .select("cliente_id")
      .eq("pode_ver_resultados", true)
      .is("excluido_em", null);
    const ids = (acessos ?? []).map((a) => a.cliente_id as string);
    if (ids.length) {
      const { data } = await supabase
        .from("clientes")
        .select("id, nome")
        .in("id", ids)
        .is("excluido_em", null)
        .order("nome");
      clientes = data ?? [];
    }
  }

  const hoje = hojeEmSaoPaulo();
  const mesAtual = hoje.slice(0, 7);
  const meses = ultimosMeses(hoje, 12);
  const pedidoCliente =
    um(sp.cliente) ?? (equipe ? await clienteEmFoco() : undefined);
  const empresaAberta = equipe ? null : (await empresaAtiva()).ativa?.id;
  const cliente =
    clientes.find((c) => c.id === pedidoCliente) ??
    clientes.find((c) => c.id === empresaAberta) ??
    clientes[0] ??
    null;
  const pedidoMes = um(sp.mes);
  let mes = mesAnterior(mesAtual);
  if (pedidoMes && COMPETENCIA.test(pedidoMes) && pedidoMes <= mesAtual) {
    mes = pedidoMes;
  } else if (cliente) {
    // sem mês na pergunta (ex.: veio do aviso): o último relatório fechado deste cliente
    const { data: ultimo } = await supabase
      .from("relatorios_gerados")
      .select("competencia")
      .eq("cliente_id", cliente.id)
      .is("excluido_em", null)
      .order("competencia", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ultimo?.competencia) mes = ultimo.competencia as string;
  }

  let relatorio: Relatorio | null = null;
  let erro: string | null = null;
  let agendamento: Agendamento = null;
  const identidade = cliente
    ? await carregarIdentidade(supabase, cliente.id)
    : null;
  if (cliente) {
    const { data, error } = await supabase.rpc("relatorio_do_cliente", {
      p_cliente: cliente.id,
      p_competencia: mes,
    });
    if (error) erro = error.message;
    else relatorio = data as Relatorio;

    if (equipe) {
      const { data: ag } = await supabase
        .from("relatorios_agendados")
        .select(
          "ativo, dia_do_mes, pdf_formato, avisar_portal, enviar_email, emails_extras",
        )
        .eq("cliente_id", cliente.id)
        .is("excluido_em", null)
        .maybeSingle();
      agendamento = (ag as Agendamento) ?? null;
    }
  }

  const endereco = (c: string, m: string) =>
    `/relatorios?cliente=${c}&mes=${m}`;
  const pdf = (formato: "vertical" | "horizontal") =>
    `/api/relatorios/pdf?cliente=${cliente?.id}&mes=${mes}&formato=${formato}`;

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Relatórios</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {equipe
            ? "O resultado do mês de cada cliente, pronto para mostrar e baixar em PDF."
            : "Veja o que a agência entregou e como foi o mês."}
        </p>
      </header>

      {!cliente ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border bg-card p-10 text-center">
          <FileBarChart2
            className="size-8 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-medium">
            {equipe
              ? "Nenhum cliente disponível para o seu cargo."
              : "A agência ainda não liberou os relatórios para você."}
          </p>
          {!equipe && (
            <p className="max-w-sm text-[13px] text-muted-foreground">
              Peça ao seu atendimento para ativar “Vê resultados” no seu acesso.
            </p>
          )}
        </div>
      ) : (
        <>
          <form
            method="get"
            action="/relatorios"
            className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
          >
            {clientes.length > 1 && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="cliente" className="text-[13px] font-medium">
                  Cliente
                </label>
                <select
                  id="cliente"
                  name="cliente"
                  defaultValue={cliente.id}
                  className="h-10 min-w-52 rounded-md border border-input bg-card px-3 text-sm"
                >
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {clientes.length === 1 && (
              <input type="hidden" name="cliente" value={cliente.id} />
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mes" className="text-[13px] font-medium">
                Mês
              </label>
              <select
                id="mes"
                name="mes"
                defaultValue={mes}
                className="h-10 min-w-52 rounded-md border border-input bg-card px-3 text-sm"
              >
                {meses.map((m) => (
                  <option key={m} value={m}>
                    {rotuloDoMes(m)}
                    {m === mesAtual ? " (em andamento)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Ver relatório
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Link
                href={endereco(cliente.id, mesAnterior(mes))}
                className={botaoLink}
              >
                ← Mês anterior
              </Link>
              {mes < mesAtual && (
                <Link
                  href={endereco(
                    cliente.id,
                    meses[meses.indexOf(mes) - 1] ?? mesAtual,
                  )}
                  className={botaoLink}
                >
                  Próximo mês →
                </Link>
              )}
            </div>
          </form>

          {erro && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              {erro}
            </p>
          )}

          {relatorio && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <a href={pdf("vertical")} className={botaoLink} download>
                  <Download className="size-4" aria-hidden="true" />
                  Baixar PDF vertical
                </a>
                <a href={pdf("horizontal")} className={botaoLink} download>
                  <Download className="size-4" aria-hidden="true" />
                  Baixar PDF horizontal
                </a>
                {equipe && (
                  <FormAcao
                    acao={fecharRelatorio}
                    mostrarOk
                    className="ml-auto flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="mes" value={mes} />
                    <BotaoEnviar variante="outline" className="h-9">
                      <RefreshCw className="size-4" aria-hidden="true" />
                      {relatorio.fixado
                        ? "Refazer o fechamento"
                        : "Fechar este mês"}
                    </BotaoEnviar>
                  </FormAcao>
                )}
              </div>
              <PainelRelatorio r={relatorio} identidade={identidade} />
            </>
          )}

          {equipe && <Recorrencia clienteId={cliente.id} atual={agendamento} />}
        </>
      )}
    </>
  );
}
