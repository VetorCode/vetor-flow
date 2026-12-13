import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioEmergencia } from "./formulario";

export const metadata: Metadata = { title: "Emergência" };

export default async function EmergenciaDoClientePage() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente") notFound();

  const { ativa } = await empresaAtiva();
  if (!ativa) notFound();

  const supabase = await criarClienteServidor();
  const [{ data: acesso }, { data: recentes }, { data: condicao }] =
    await Promise.all([
      supabase
        .from("acessos_cliente")
        .select("id")
        .eq("cliente_id", ativa.id)
        .eq("pode_solicitar", true)
        .is("excluido_em", null)
        .limit(1),
      supabase
        .from("emergencias")
        .select("id, motivo, status, criado_em, atendida_em")
        .eq("cliente_id", ativa.id)
        .order("criado_em", { ascending: false })
        .limit(5),
      supabase.rpc("condicao_da_emergencia", { p_cliente: ativa.id }),
    ]);
  if (!acesso?.length) notFound();
  const aberta = (recentes ?? []).some((e) => e.status === "aberta");
  const data = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });

  return (
    <>
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Início
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">Emergência</h1>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          Use só quando algo urgente não puder esperar o fluxo normal de
          pedidos. A agência recebe o aviso na hora. Para o dia a dia, use
          “Fazer um pedido”.
        </p>
      </header>
      {aberta ? (
        <p className="max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Já existe uma emergência aberta para {ativa.nome}. A agência foi
          avisada e vai falar com você.
        </p>
      ) : (
        <FormularioEmergencia
          empresa={ativa}
          valor={condicao?.[0]?.cobrada ? Number(condicao[0].valor ?? 0) : null}
        />
      )}
      {(recentes?.length ?? 0) > 0 && (
        <section className="flex max-w-xl flex-col gap-2">
          <h2 className="text-base font-semibold">Últimas emergências</h2>
          <ul className="flex flex-col gap-2">
            {recentes!.map((e) => (
              <li key={e.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="line-clamp-2">{e.motivo as string}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.format(new Date(e.criado_em as string))} ·{" "}
                  {e.status === "aberta" ? "Em andamento" : "Atendida"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
