import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { quandoReuniao } from "@/lib/reunioes";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Reuniões do cliente" };

export default async function ReunioesDoClientePage({
  params,
}: PageProps<"/clientes/[id]/reunioes">) {
  const { id } = await params;
  const { cliente } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("reunioes")
    .select("id, titulo, inicio, status, ata, decisoes")
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .neq("status", "cancelada")
    .order("inicio", { ascending: false });
  return (
    <div className="flex flex-col gap-3">
      {(data ?? []).length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nenhuma reunião com este cliente. Agende em Reuniões.
        </p>
      )}
      {(data ?? []).map((r) => (
        <Card key={r.id} className="gap-1 p-4">
          <Link
            href={`/reunioes/${r.id}`}
            className="text-sm font-semibold hover:underline"
          >
            {quandoReuniao(r.inicio as string)} · {r.titulo}
          </Link>
          <p className="text-xs text-muted-foreground">
            {r.status === "agendada" ? "Agendada" : "Realizada"}
            {r.ata || r.decisoes ? " · com ata" : " · sem ata"}
          </p>
          {r.decisoes && (
            <p className="whitespace-pre-line text-sm">{r.decisoes}</p>
          )}
        </Card>
      ))}
    </div>
  );
}
