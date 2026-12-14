import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dataBr } from "@/lib/contratos";
import {
  COR_STATUS_DIARIA,
  ROTULO_COBERTURA,
  ROTULO_PERIODO,
  ROTULO_STATUS_DIARIA,
} from "@/lib/diarias";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { cancelarDiaria } from "../../diarias/actions";
import { FormularioDiaria } from "../../diarias/formulario-diaria";

export const metadata: Metadata = { title: "Agendar diária" };

export default async function DiariasDoClientePage() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();
  const { ativa } = await empresaAtiva();
  if (!ativa) notFound();

  const supabase = await criarClienteServidor();
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const [
    { data: acesso },
    { data: lista },
    { data: saldo },
    { data: comAudio },
  ] = await Promise.all([
    supabase
      .from("acessos_cliente")
      .select("id")
      .eq("cliente_id", ativa.id)
      .eq("pode_solicitar", true)
      .is("excluido_em", null)
      .limit(1),
    supabase
      .from("diarias")
      .select(
        "id, data, periodo, local, descricao, cobertura, valor, status, nota",
      )
      .eq("cliente_id", ativa.id)
      .order("data", { ascending: false })
      .limit(30),
    supabase.rpc("saldo_de_diarias", { p_cliente: ativa.id, p_data: hoje }),
    supabase.rpc("clientes_com_audiovisual"),
  ]);
  if (!acesso?.length) notFound();
  // diária é do Audiovisual: sem esse serviço no contrato, a empresa não agenda
  if (!((comAudio ?? []) as string[]).includes(ativa.id)) notFound();
  const diarias = (lista ?? []) as {
    id: string;
    data: string;
    periodo: keyof typeof ROTULO_PERIODO;
    local: string;
    descricao: string;
    cobertura: keyof typeof ROTULO_COBERTURA;
    valor: number | string | null;
    status: keyof typeof ROTULO_STATUS_DIARIA;
    nota: string | null;
  }[];
  const disponiveis = Number(saldo ?? 0);

  return (
    <>
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Início
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">Agendar diária</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Peça um dia da equipe de filmagem para {ativa.nome}.{" "}
          {disponiveis > 0
            ? `Seu contrato tem ${disponiveis} diária${disponiveis > 1 ? "s" : ""} disponível${disponiveis > 1 ? "is" : ""} neste mês.`
            : "Seu contrato não tem diária disponível neste mês; você pode contratar direto ou pedir uma adicional."}
        </p>
      </header>
      <FormularioDiaria clientes={[ativa]} hoje={hoje} />
      {diarias.length > 0 && (
        <section className="flex max-w-xl flex-col gap-2">
          <h2 className="text-base font-semibold">Suas diárias</h2>
          <ul className="flex flex-col gap-2">
            {diarias.map((d) => (
              <li
                key={d.id}
                className="flex flex-col gap-1.5 rounded-lg border bg-card p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {dataBr(d.data)} · {ROTULO_PERIODO[d.periodo]}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      COR_STATUS_DIARIA[d.status],
                    )}
                  >
                    {ROTULO_STATUS_DIARIA[d.status]}
                  </span>
                </div>
                <p>{d.local}</p>
                <p className="text-muted-foreground">{d.descricao}</p>
                <p className="text-xs text-muted-foreground">
                  {ROTULO_COBERTURA[d.cobertura]}
                  {d.valor !== null &&
                    d.cobertura !== "contrato" &&
                    ` · ${Number(d.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`}
                  {d.nota && ` · ${d.nota}`}
                </p>
                {d.status === "solicitada" && (
                  <FormAcao acao={cancelarDiaria} className="flex">
                    <input type="hidden" name="id" value={d.id} />
                    <BotaoEnviar variante="outline">
                      Cancelar pedido
                    </BotaoEnviar>
                  </FormAcao>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
