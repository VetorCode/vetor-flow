import { criarClienteServidor } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/r/[codigo]">,
) {
  const { codigo } = await params;
  const partes = /^([1-9]\d{0,9})-([0-9a-f]{8})$/.exec(codigo);
  const headers = { "Cache-Control": "private, no-store" };
  const ausente = () =>
    new Response("Pedido indisponível", { status: 404, headers });
  if (!partes || Number(partes[1]) > 2147483647) return ausente();

  // O número é local à agência. O prefixo evita trocar de pedido ao alternar
  // a agência ativa. A autorização continua exclusivamente nas políticas RLS.
  const db = await criarClienteServidor();
  const { data, error } = await db
    .from("pedidos")
    .select("id")
    .eq("numero", Number(partes[1]))
    .is("excluido_em", null)
    .maybeSingle();
  if (error)
    return new Response("Consulta indisponível", { status: 503, headers });
  if (!data?.id.startsWith(partes[2] + "-")) return ausente();
  return new Response(null, {
    status: 307,
    headers: { ...headers, Location: "/pedidos/" + data.id },
  });
}
