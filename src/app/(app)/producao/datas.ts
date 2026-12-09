import "server-only";
import { datasNoPeriodo, type DataComemorativa } from "@/lib/feriados";
import { criarClienteServidor } from "@/lib/supabase/server";
import { gradeDoMes } from "@/lib/producao";

export type DataDoCalendario = {
  id: string;
  clienteId: string;
  cliente: string;
  titulo: string;
  data: string;
};

/** Datas comemorativas dos clientes que caem na grade do mês (o RLS já limita aos clientes da pessoa). */
export async function carregarDatasDoMes(
  mes: string,
  cliente: string | null,
): Promise<DataDoCalendario[]> {
  const semanas = gradeDoMes(mes);
  const inicio = semanas[0][0].data;
  const fim = semanas[semanas.length - 1][6].data;
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("datas_comemorativas")
    .select("id, cliente_id, titulo, dia, mes, ano, antecedencia_dias")
    .is("excluido_em", null)
    .limit(1000);
  if (cliente) q = q.eq("cliente_id", cliente);
  const { data } = await q;
  const itens = (data ?? []) as (DataComemorativa & { cliente_id: string })[];
  const nesta = datasNoPeriodo(itens, inicio, fim);
  if (!nesta.length) return [];
  const ids = [...new Set(nesta.map((d) => d.cliente_id))];
  const { data: clientes } = await supabase
    .from("clientes")
    .select("id, nome")
    .in("id", ids);
  const nomes = new Map(
    (clientes ?? []).map((c) => [c.id as string, c.nome as string]),
  );
  return nesta
    .map((d) => ({
      id: d.id,
      clienteId: d.cliente_id,
      cliente: nomes.get(d.cliente_id) ?? "Cliente",
      titulo: d.titulo,
      data: d.data,
    }))
    .sort(
      (a, b) =>
        a.data.localeCompare(b.data) || a.cliente.localeCompare(b.cliente),
    );
}
