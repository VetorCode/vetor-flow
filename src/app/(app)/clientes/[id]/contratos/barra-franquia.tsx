import type { Saldo } from "@/lib/contratos";
import {
  nomeCompetencia,
  situacaoFranquia,
  type SituacaoFranquia,
} from "@/lib/contratos";
import { cn } from "@/lib/utils";

const COR: Record<SituacaoFranquia, string> = {
  ok: "bg-primary",
  alerta: "bg-amber-500",
  excedente: "bg-destructive",
  autorizado: "bg-blue-600",
};
const ROTULO: Record<SituacaoFranquia, string> = {
  ok: "Dentro da franquia",
  alerta: "Perto do limite",
  excedente: "Excedente sem autorização",
  autorizado: "Excedente autorizado",
};
export const COR_SELO: Record<SituacaoFranquia, string> = {
  ok: "bg-accent text-accent-foreground",
  alerta: "bg-amber-50 text-amber-800",
  excedente: "bg-red-50 text-red-700",
  autorizado: "bg-blue-50 text-blue-700",
};

/** Barra de consumo do item: reservado + consumido contra o contratado. */
export function BarraFranquia({ saldo, nome }: { saldo: Saldo; nome: string }) {
  const situacao = situacaoFranquia(saldo);
  const usado = saldo.reservado + saldo.consumido;
  const pct = Math.min(Number(saldo.percentual), 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-label={`Consumo de ${nome} em ${nomeCompetencia(saldo.competencia)}`}
        aria-valuemin={0}
        aria-valuemax={saldo.contratado}
        aria-valuenow={usado}
        aria-valuetext={`${usado} de ${saldo.contratado} usados`}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full", COR[situacao])}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          <strong className="font-semibold text-foreground">{usado}</strong> de{" "}
          {saldo.contratado} · {nomeCompetencia(saldo.competencia)}
        </span>
        <span>{saldo.consumido} entregues</span>
        <span>{saldo.reservado} reservadas</span>
        <span>{saldo.saldo} livres</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 font-medium",
            COR_SELO[situacao],
          )}
        >
          {ROTULO[situacao]}
        </span>
        {saldo.excedente > 0 && (
          <span>
            {saldo.excedente} acima · {saldo.excedente_autorizado} autorizadas
          </span>
        )}
      </div>
    </div>
  );
}
