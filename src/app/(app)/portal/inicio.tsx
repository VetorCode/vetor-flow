import Link from "next/link";
import { ChevronRight, Clapperboard, Plus, Siren } from "lucide-react";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataBr } from "@/lib/contratos";
import {
  COR_ESTADO_PEDIDO,
  ROTULO_FASE,
  STATUS_PECA,
  faseDoCliente,
  type EstadoPedido,
  type StatusPeca,
} from "@/lib/pedidos";
import { GRUPOS_PORTAL, agruparPecas, type GrupoPortal } from "@/lib/portal";
import { cn } from "@/lib/utils";

type PecaPortal = {
  id: string;
  pedido_id: string;
  titulo: string;
  plataforma: string | null;
  data_publicacao: string | null;
  status: StatusPeca;
};
type PedidoPortal = {
  id: string;
  numero: number;
  titulo: string;
  estado: EstadoPedido;
};

const COR_GRUPO: Record<GrupoPortal, string> = {
  aprovar: "bg-amber-50 text-amber-800",
  ajuste: "bg-orange-50 text-orange-800",
  aprovadas: "bg-green-50 text-green-700",
};

/** Início do portal: o que espera aprovação do cliente, o que está em ajuste e o andamento dos pedidos. */
export async function InicioPortal({ empresaId }: { empresaId?: string }) {
  const supabase = await criarClienteServidor();
  const [
    { data: pecasBd },
    { data: pedidosBd },
    { data: acessosBd },
    { data: comAudiovisual },
  ] = await Promise.all([
    supabase
      .from("pecas")
      .select("id, pedido_id, titulo, plataforma, data_publicacao, status")
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .limit(300),
    supabase
      .from("pedidos")
      .select("id, numero, titulo, estado")
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .in("estado", ["triagem", "em_producao"])
      .order("numero", { ascending: false })
      .limit(100),
    supabase
      .from("acessos_cliente")
      .select("id")
      .eq("pode_solicitar", true)
      .match(empresaId ? { cliente_id: empresaId } : {})
      .is("excluido_em", null)
      .limit(1),
    supabase.rpc("clientes_com_audiovisual"),
  ]);
  const podeSolicitar = (acessosBd?.length ?? 0) > 0;
  // diária é do Audiovisual: o botão só aparece para empresa com esse serviço no contrato
  const comDiaria = ((comAudiovisual ?? []) as string[]).filter(
    (id) => !empresaId || id === empresaId,
  );
  const podeAgendarDiaria = podeSolicitar && comDiaria.length > 0;
  const pecas = (pecasBd ?? []) as PecaPortal[];
  const pedidos = (pedidosBd ?? []) as PedidoPortal[];
  const grupos = agruparPecas(pecas);
  const nomePedido = (id: string) => pedidos.find((p) => p.id === id);

  return (
    <>
      {podeSolicitar && (
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/portal/pedidos/novo"
            className="inline-flex h-10 w-fit items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Fazer um pedido
          </Link>
          {podeAgendarDiaria && (
            <Link
              href="/portal/diarias"
              className="inline-flex h-10 w-fit items-center gap-2 rounded-md border px-4 text-sm font-semibold hover:bg-muted"
            >
              <Clapperboard className="size-4" />
              Agendar diária
            </Link>
          )}
          <Link
            href="/portal/emergencia"
            className="inline-flex h-10 w-fit items-center gap-2 rounded-md border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            <Siren className="size-4" />
            Emergência
          </Link>
        </div>
      )}
      {(["aprovar", "ajuste"] as const).map((g) => (
        <section
          key={g}
          aria-labelledby={`g-${g}`}
          className="flex flex-col gap-2"
        >
          <h2 id={`g-${g}`} className="text-base font-semibold">
            {GRUPOS_PORTAL[g].titulo}
            {grupos[g].length > 0 && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {grupos[g].length}
              </span>
            )}
          </h2>
          <ListaPecas
            pecas={grupos[g]}
            grupo={g}
            vazio={GRUPOS_PORTAL[g].vazio}
          />
        </section>
      ))}

      <section aria-labelledby="g-pedidos" className="flex flex-col gap-2">
        <h2 id="g-pedidos" className="text-base font-semibold">
          Pedidos em andamento
        </h2>
        {pedidos.length ? (
          <ul className="overflow-hidden rounded-xl border bg-card">
            {pedidos.map((p) => {
              const fase = faseDoCliente(
                p.estado,
                pecas.filter((x) => x.pedido_id === p.id).map((x) => x.status),
              );
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 border-b px-4 py-3 text-sm last:border-0"
                >
                  <span className="text-muted-foreground">#{p.numero}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {p.titulo}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      COR_ESTADO_PEDIDO[p.estado],
                    )}
                  >
                    {ROTULO_FASE[fase]}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
            Nenhum pedido em andamento.
          </p>
        )}
      </section>

      <section aria-labelledby="g-aprovadas" className="flex flex-col gap-2">
        <h2 id="g-aprovadas" className="text-base font-semibold">
          {GRUPOS_PORTAL.aprovadas.titulo}
        </h2>
        <ListaPecas
          pecas={grupos.aprovadas}
          grupo="aprovadas"
          vazio={GRUPOS_PORTAL.aprovadas.vazio}
          pedidoDe={nomePedido}
        />
      </section>
    </>
  );

  function ListaPecas({
    pecas,
    grupo,
    vazio,
    pedidoDe,
  }: {
    pecas: PecaPortal[];
    grupo: GrupoPortal;
    vazio: string;
    pedidoDe?: (id: string) => PedidoPortal | undefined;
  }) {
    if (!pecas.length)
      return (
        <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
          {vazio}
        </p>
      );
    return (
      <ul className="overflow-hidden rounded-xl border bg-card">
        {pecas.map((p) => {
          const pedido = (pedidoDe ?? nomePedido)(p.pedido_id);
          return (
            <li key={p.id} className="border-b last:border-0">
              <Link
                href={`/portal/pecas/${p.id}`}
                className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.titulo}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {[
                      pedido && `Pedido #${pedido.numero}`,
                      p.plataforma,
                      p.data_publicacao &&
                        `publica em ${dataBr(p.data_publicacao)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    COR_GRUPO[grupo],
                  )}
                >
                  {grupo === "aprovar" ? "Revisar" : STATUS_PECA[p.status]}
                </span>
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }
}
