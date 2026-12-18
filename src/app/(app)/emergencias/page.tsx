import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atenderEmergencia } from "./actions";

export const metadata: Metadata = { title: "Emergências" };

export default async function EmergenciasPage() {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "pedidos.triar")
  )
    notFound();

  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  const { data: lista } = await supabase
    .from("emergencias")
    .select(
      "id, cliente_id, motivo, telefone, cobrada, valor, status, nota, criado_em, atendida_em, clientes(nome)",
    )
    .match(foco ? { cliente_id: foco } : {})
    .order("criado_em", { ascending: false })
    .limit(50);
  const emergencias = (lista ?? []) as unknown as {
    id: string;
    motivo: string;
    telefone: string | null;
    cobrada: boolean;
    valor: number | string | null;
    status: "aberta" | "atendida";
    nota: string | null;
    criado_em: string;
    atendida_em: string | null;
    clientes: { nome: string } | { nome: string }[] | null;
  }[];
  const nomeDe = (e: (typeof emergencias)[number]) =>
    (Array.isArray(e.clientes) ? e.clientes[0]?.nome : e.clientes?.nome) ??
    "Cliente";
  const abertas = emergencias.filter((e) => e.status === "aberta");
  const atendidas = emergencias.filter((e) => e.status === "atendida");
  const data = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Emergências</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pedidos urgentes acionados pelos clientes. Fale com o cliente e depois
          marque como atendida.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">
          Abertas
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {abertas.length}
          </span>
        </h2>
        {abertas.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma emergência aberta.
          </p>
        )}
        {abertas.map((e) => (
          <article
            key={e.id}
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/40 p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold">{nomeDe(e)}</h3>
              <span className="text-xs text-muted-foreground">
                {data.format(new Date(e.criado_em))}
              </span>
            </div>
            <p className="text-sm whitespace-pre-wrap">{e.motivo}</p>
            <p className="text-sm font-medium">
              {e.cobrada
                ? `Cobrada: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(e.valor ?? 0))} (pelo contrato)`
                : "Sem cobrança (pelo contrato)"}
            </p>
            {e.telefone && (
              <p className="text-sm">
                Telefone:{" "}
                <a className="font-medium underline" href={`tel:${e.telefone}`}>
                  {e.telefone}
                </a>
              </p>
            )}
            <FormAcao
              acao={atenderEmergencia}
              className="flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="id" value={e.id} />
              <Input
                name="nota"
                maxLength={1000}
                className="min-w-60 flex-1"
                placeholder="O que foi feito (opcional)"
              />
              <BotaoEnviar>Marcar como atendida</BotaoEnviar>
            </FormAcao>
          </article>
        ))}
      </section>

      {atendidas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">Atendidas</h2>
          <ul className="flex flex-col gap-2">
            {atendidas.map((e) => (
              <li key={e.id} className="rounded-lg border bg-card p-3 text-sm">
                <p className="font-medium">{nomeDe(e)}</p>
                <p className="line-clamp-2 text-muted-foreground">{e.motivo}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.format(new Date(e.criado_em))}
                  {e.atendida_em &&
                    ` · atendida em ${data.format(new Date(e.atendida_em))}`}
                  {e.nota && ` · ${e.nota}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
