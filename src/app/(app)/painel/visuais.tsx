import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TOM = {
  neutro: "border-border bg-card",
  verde: "border-emerald-200 bg-emerald-50",
  ambar: "border-amber-200 bg-amber-50",
  vermelho: "border-red-200 bg-red-50",
} as const;
export type Tom = keyof typeof TOM;

/** Cartão de número grande, para a faixa de indicadores do topo do painel. */
export function Indicador({
  rotulo,
  valor,
  Icone,
  nota,
  tom = "neutro",
  variacao,
}: {
  rotulo: string;
  valor: number | string;
  Icone: LucideIcon;
  nota?: string;
  tom?: Tom;
  /** diferença para o período anterior; mostra seta */
  variacao?: number;
}) {
  const Seta =
    variacao === undefined || variacao === 0
      ? Minus
      : variacao > 0
        ? ArrowUpRight
        : ArrowDownRight;
  return (
    <li className={cn("rounded-xl border p-4", TOM[tom])}>
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="text-xs font-semibold tracking-wide uppercase">
          {rotulo}
        </span>
        <Icone className="size-4" aria-hidden="true" />
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl leading-none font-bold tabular-nums">
          {valor}
        </span>
        {variacao !== undefined && (
          <span
            className={cn(
              "inline-flex items-center text-xs font-semibold",
              variacao > 0
                ? "text-emerald-700"
                : variacao < 0
                  ? "text-red-700"
                  : "text-muted-foreground",
            )}
          >
            <Seta className="size-3.5" aria-hidden="true" />
            {Math.abs(variacao)}
          </span>
        )}
      </div>
      {nota && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
    </li>
  );
}

export type Segmento = { valor: number; classe: string; rotulo: string };

/** Linha de gráfico de barras horizontais, com segmentos empilhados separados por 2px. */
export function LinhaDeBarra({
  rotulo,
  href,
  segmentos,
  maximo,
  direita,
  detalhe,
}: {
  rotulo: string;
  href?: string;
  segmentos: Segmento[];
  maximo: number;
  direita?: React.ReactNode;
  detalhe?: React.ReactNode;
}) {
  const ativos = segmentos.filter((s) => s.valor > 0);
  const soma = ativos.reduce((n, s) => n + s.valor, 0);
  const largura = maximo > 0 ? Math.max(4, (soma / maximo) * 100) : 0;
  const nome = (
    <span className="min-w-0 flex-1 truncate text-sm font-medium">
      {rotulo}
    </span>
  );
  return (
    <li className="py-2">
      <div className="flex items-baseline gap-3">
        {href ? (
          <Link
            href={href}
            className="min-w-0 flex-1 truncate text-sm font-medium underline-offset-4 hover:underline"
          >
            {rotulo}
          </Link>
        ) : (
          nome
        )}
        {direita && (
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {direita}
          </span>
        )}
      </div>
      <div
        className="mt-1.5 h-2 rounded-full bg-muted"
        role="img"
        aria-label={`${rotulo}: ${ativos.map((s) => `${s.valor} ${s.rotulo}`).join(", ") || "nada"}`}
      >
        <div
          className="flex h-full gap-0.5 overflow-hidden rounded-full"
          style={{ width: `${largura}%` }}
        >
          {ativos.map((s) => (
            <span
              key={s.rotulo}
              className={cn("h-full", s.classe)}
              style={{ flexGrow: s.valor }}
            />
          ))}
        </div>
      </div>
      {detalhe && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">{detalhe}</div>
      )}
    </li>
  );
}

export function Selo({
  children,
  tom,
}: {
  children: React.ReactNode;
  tom: "vermelho" | "ambar" | "neutro";
}) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-semibold",
        tom === "vermelho" && "bg-red-100 text-red-800",
        tom === "ambar" && "bg-amber-100 text-amber-900",
        tom === "neutro" && "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** Legenda de cores de um gráfico (cor + nome, nunca só cor). */
export function Legenda({
  itens,
}: {
  itens: { classe: string; rotulo: string }[];
}) {
  return (
    <ul className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {itens.map((i) => (
        <li key={i.rotulo} className="flex items-center gap-1.5">
          <span
            className={cn("size-2.5 rounded-sm", i.classe)}
            aria-hidden="true"
          />
          {i.rotulo}
        </li>
      ))}
    </ul>
  );
}

const MESES = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
];

/** Folhinha com mês e dia, para as próximas datas. */
export function Folhinha({ iso }: { iso: string }) {
  const [, m, d] = iso.split("-");
  return (
    <span className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-lg border bg-card text-center leading-none">
      <span className="w-full bg-violet-600 py-0.5 text-[10px] font-bold tracking-wide text-white">
        {MESES[Number(m) - 1]}
      </span>
      <span className="py-1 text-lg font-bold tabular-nums">{Number(d)}</span>
    </span>
  );
}
