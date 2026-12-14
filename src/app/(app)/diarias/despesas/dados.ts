import "server-only";
import { ROTULO_CATEGORIA_DESPESA, type CategoriaDespesa } from "@/lib/diarias";
import { criarClienteServidor } from "@/lib/supabase/server";

export type LinhaDespesa = {
  id: string;
  diaria_id: string;
  data: string;
  cliente: string;
  local: string;
  status: string;
  categoria: CategoriaDespesa;
  descricao: string;
  valor: number;
  comprovante: string | null;
  painel_antes: string | null;
  painel_depois: string | null;
  foto_adicional: string | null;
  latitude: number | null;
  longitude: number | null;
};

/**
 * Diárias do mês (confirmadas ou realizadas) com suas despesas, já sob as regras de acesso (RLS).
 * Com `diaria`, traz só aquela diária (qualquer mês).
 */
export async function carregarDespesas(
  mes: string,
  cliente: string | null,
  diaria: string | null = null,
) {
  const supabase = await criarClienteServidor();
  const [ano, m] = mes.split("-").map(Number);
  const inicio = `${mes}-01`;
  const fim = new Date(Date.UTC(ano, m, 1)).toISOString().slice(0, 10);
  let q = supabase
    .from("diarias")
    .select("id, data, local, status, cliente_id, clientes(nome)")
    .in("status", ["confirmada", "realizada"])
    .order("data");
  q = diaria ? q.eq("id", diaria) : q.gte("data", inicio).lt("data", fim);
  if (cliente) q = q.eq("cliente_id", cliente);
  const { data } = await q;
  const diarias = (data ?? []) as unknown as {
    id: string;
    data: string;
    local: string;
    status: string;
    clientes: { nome: string } | { nome: string }[] | null;
  }[];
  const { data: despesas } = diarias.length
    ? await supabase
        .from("diaria_despesas")
        .select(
          "id, diaria_id, categoria, descricao, valor, comprovante_caminho, painel_antes_caminho, painel_depois_caminho, foto_adicional_caminho, gps_latitude, gps_longitude",
        )
        .in(
          "diaria_id",
          diarias.map((d) => d.id),
        )
        .order("criado_em")
    : { data: [] };
  const linhas: LinhaDespesa[] = [];
  for (const d of diarias) {
    const nome =
      (Array.isArray(d.clientes) ? d.clientes[0]?.nome : d.clientes?.nome) ??
      "Cliente";
    for (const x of (despesas ?? []).filter((x) => x.diaria_id === d.id))
      linhas.push({
        id: x.id as string,
        diaria_id: d.id,
        data: d.data,
        cliente: nome,
        local: d.local,
        status: d.status,
        categoria:
          (x.categoria as string) in ROTULO_CATEGORIA_DESPESA
            ? (x.categoria as CategoriaDespesa)
            : "outros",
        descricao: x.descricao as string,
        valor: Number(x.valor),
        comprovante: (x.comprovante_caminho as string | null) ?? null,
        painel_antes: (x.painel_antes_caminho as string | null) ?? null,
        painel_depois: (x.painel_depois_caminho as string | null) ?? null,
        foto_adicional: (x.foto_adicional_caminho as string | null) ?? null,
        latitude: x.gps_latitude == null ? null : Number(x.gps_latitude),
        longitude: x.gps_longitude == null ? null : Number(x.gps_longitude),
      });
  }
  return { diarias, linhas };
}
