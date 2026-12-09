import { PRIORIDADE } from "@/lib/pedidos";
import { dataBr } from "@/lib/contratos";
import { cn } from "@/lib/utils";
import type { PecaProducao } from "./dados";

/** Cor da etapa: trabalho neutro, aprovação interna violeta, aprovação do cliente âmbar. */
export function corDaEtapa(
  tipo: PecaProducao["etapaTipo"],
  status: PecaProducao["status"],
) {
  if (status === "concluida") return "bg-muted text-muted-foreground";
  if (status === "cancelada") return "bg-red-50 text-red-700";
  if (tipo === "aprovacao_cliente") return "bg-amber-50 text-amber-800";
  if (tipo === "aprovacao_interna") return "bg-violet-50 text-violet-700";
  return "bg-accent text-accent-foreground";
}

export function ChipEtapa({ p }: { p: PecaProducao }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap",
        corDaEtapa(p.etapaTipo, p.status),
      )}
    >
      {p.etapa}
    </span>
  );
}

export function ChipPrioridade({ p }: { p: PecaProducao }) {
  if (p.prioridade !== "alta" && p.prioridade !== "urgente") return null;
  return (
    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
      {PRIORIDADE[p.prioridade]}
    </span>
  );
}

/** Prazo da etapa atual, em vermelho se atrasado e em âmbar se for hoje. */
export function Prazo({ p }: { p: PecaProducao }) {
  if (!p.etapaPrazo)
    return <span className="text-xs text-muted-foreground">—</span>;
  const aberta = p.status !== "concluida" && p.status !== "cancelada";
  return (
    <span
      className={cn(
        "text-xs whitespace-nowrap",
        aberta && p.situacao === "atrasada" && "font-semibold text-destructive",
        aberta && p.situacao === "hoje" && "font-semibold text-amber-800",
        !(aberta && (p.situacao === "atrasada" || p.situacao === "hoje")) &&
          "text-muted-foreground",
      )}
    >
      {dataBr(p.etapaPrazo)}
      {aberta && p.situacao === "atrasada" && " · atrasada"}
      {aberta && p.situacao === "hoje" && " · hoje"}
    </span>
  );
}
