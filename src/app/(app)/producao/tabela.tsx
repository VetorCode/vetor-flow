import { TipoPecaTag } from "@/components/tipo-peca-tag";
import Link from "next/link";
import { dataBr } from "@/lib/contratos";
import { cn } from "@/lib/utils";
import type { PecaProducao } from "./dados";
import { ChipEtapa, ChipPrioridade, Prazo } from "./comum";

export function Tabela({ pecas }: { pecas: PecaProducao[] }) {
  if (!pecas.length) {
    return (
      <p className="rounded-xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
        Nenhuma peça com esses filtros.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[860px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <th scope="col" className="px-4 py-2.5">
              Peça
            </th>
            <th scope="col" className="px-3 py-2.5">
              Cliente
            </th>
            <th scope="col" className="px-3 py-2.5">
              Tipo e formato
            </th>
            <th scope="col" className="px-3 py-2.5">
              Etapa
            </th>
            <th scope="col" className="px-3 py-2.5">
              Responsável
            </th>
            <th scope="col" className="px-3 py-2.5">
              Prazo da etapa
            </th>
            <th scope="col" className="px-3 py-2.5">
              Publicação
            </th>
          </tr>
        </thead>
        <tbody>
          {pecas.map((p) => (
            <tr key={p.id} className="border-b last:border-0 hover:bg-muted/40">
              <td className="max-w-72 px-4 py-2.5">
                <Link
                  href={`/pedidos/${p.pedidoId}`}
                  className="block truncate font-medium hover:underline"
                >
                  {p.titulo}
                </Link>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    #{p.pedidoNumero} {p.pedidoTitulo}
                  </span>
                  <ChipPrioridade p={p} />
                </div>
                {p.tema && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: p.temaCor ?? "#94a3b8" }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {p.frente} · {p.tema}
                    </span>
                  </div>
                )}
                {p.motivoDevolucao && (
                  <div className="mt-0.5 truncate text-xs text-orange-700">
                    Devolvida: {p.motivoDevolucao}
                  </div>
                )}
              </td>
              <td className="px-3 py-2.5">{p.cliente}</td>
              <td className="px-3 py-2.5">
                <TipoPecaTag tipo={p.tipo} />
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {p.formato}
                </div>
              </td>
              <td className="px-3 py-2.5">
                <ChipEtapa p={p} />
              </td>
              <td
                className={cn(
                  "px-3 py-2.5",
                  !p.responsavel &&
                    p.etapaTipo !== null &&
                    "text-muted-foreground italic",
                )}
              >
                {p.responsavel ?? (p.etapaTipo ? "Sem responsável" : "—")}
              </td>
              <td className="px-3 py-2.5">
                <Prazo p={p} />
              </td>
              <td className="px-3 py-2.5 text-muted-foreground">
                {p.dataPublicacao ? dataBr(p.dataPublicacao) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
