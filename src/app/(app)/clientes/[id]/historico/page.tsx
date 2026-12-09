import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { descreverAtividade, type Atividade } from "@/lib/atividades";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Histórico do cliente" };

export default async function HistoricoPage({
  params,
}: PageProps<"/clientes/[id]/historico">) {
  const { id } = await params;
  const { cliente, podeVerHistorico } = await carregarCliente(id);
  if (!podeVerHistorico) notFound();

  const supabase = await criarClienteServidor();
  // contratos, itens e autorizações do cliente também entram no histórico
  const { data: contratos } = await supabase
    .from("contratos")
    .select("id")
    .eq("cliente_id", cliente.id);
  const idsContrato = (contratos ?? []).map((c) => c.id as string);
  const { data: itens } = idsContrato.length
    ? await supabase
        .from("contrato_itens")
        .select("id")
        .in("contrato_id", idsContrato)
    : { data: [] };
  const idsItem = (itens ?? []).map((i) => i.id as string);
  const filtros = [
    `registro_id.eq.${cliente.id}`,
    `depois->>cliente_id.eq.${cliente.id}`,
    `antes->>cliente_id.eq.${cliente.id}`,
    ...(idsContrato.length
      ? [
          `depois->>contrato_id.in.(${idsContrato.join(",")})`,
          `antes->>contrato_id.in.(${idsContrato.join(",")})`,
        ]
      : []),
    ...(idsItem.length
      ? [`depois->>contrato_item_id.in.(${idsItem.join(",")})`]
      : []),
  ];
  const { data } = await supabase
    .from("atividades")
    .select("id, ator_id, acao, tabela, antes, depois, criado_em")
    .or(filtros.join(","))
    .order("criado_em", { ascending: false })
    .limit(100);
  const atividades = (data ?? []) as Atividade[];
  const atores = [
    ...new Set(atividades.map((a) => a.ator_id).filter(Boolean)),
  ] as string[];
  const { data: pessoas } = atores.length
    ? await supabase.from("pessoas").select("id, nome").in("id", atores)
    : { data: [] as { id: string; nome: string }[] };
  const nome = (id: string | null) =>
    id ? (pessoas?.find((p) => p.id === id)?.nome ?? "Alguém") : "Sistema";

  return (
    <section
      aria-label="Histórico"
      className="overflow-hidden rounded-xl border bg-card"
    >
      <ol>
        {atividades.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b px-5 py-3 text-sm last:border-0"
          >
            <time
              className="w-32 shrink-0 text-xs text-muted-foreground"
              dateTime={a.criado_em}
            >
              {new Date(a.criado_em).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "America/Sao_Paulo",
              })}
            </time>
            <span>
              <strong className="font-medium">{nome(a.ator_id)}</strong>{" "}
              {descreverAtividade(a)}
            </span>
          </li>
        ))}
        {!atividades.length && (
          <li className="px-5 py-6 text-sm text-muted-foreground">
            Nada registrado ainda.
          </li>
        )}
      </ol>
    </section>
  );
}
