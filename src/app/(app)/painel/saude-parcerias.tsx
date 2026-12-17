import Link from "next/link";
import {
  AlarmClock,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Hourglass,
  MessageCircleQuestion,
  Repeat2,
  ShieldAlert,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  O_QUE_FAZER,
  ROTULO_RISCO,
  ROTULO_SINAL,
  type NivelRisco,
  type ResumoCliente,
} from "@/lib/painel";
import { cn } from "@/lib/utils";

const NIVEIS: NivelRisco[] = ["alto", "medio", "atencao"];

const VISUAL: Record<
  NivelRisco,
  {
    curto: string;
    Icone: LucideIcon;
    tile: string;
    selo: string;
    barra: string;
  }
> = {
  alto: {
    curto: "Risco alto",
    Icone: ShieldAlert,
    tile: "border-red-200 bg-red-50 text-red-900",
    selo: "bg-red-100 text-red-800",
    barra: "bg-red-500",
  },
  medio: {
    curto: "Risco médio",
    Icone: TriangleAlert,
    tile: "border-amber-200 bg-amber-50 text-amber-900",
    selo: "bg-amber-100 text-amber-900",
    barra: "bg-amber-500",
  },
  atencao: {
    curto: "Fique de olho",
    Icone: CircleAlert,
    tile: "border-sky-200 bg-sky-50 text-sky-900",
    selo: "bg-sky-100 text-sky-900",
    barra: "bg-sky-500",
  },
};

const ICONE_SINAL: Record<string, LucideIcon> = {
  refacao: Repeat2,
  atraso: AlarmClock,
  pedido_atrasado: CalendarX2,
  triagem_parada: Hourglass,
  cliente_sem_resposta: MessageCircleQuestion,
};

/** Pontos que enchem o medidor: 6 já é risco alto, então 9 é o teto visual. */
const TETO_PONTOS = 9;

export function SaudeDasParcerias({ resumos }: { resumos: ResumoCliente[] }) {
  if (resumos.length === 0) {
    return (
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">Saúde das parcerias</h2>
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="size-5" aria-hidden="true" />
          Nenhum cliente com sinal de risco agora. Parcerias em dia.
        </p>
      </section>
    );
  }

  const porNivel = Object.fromEntries(
    NIVEIS.map((n) => [n, resumos.filter((r) => r.nivel === n).length]),
  ) as Record<NivelRisco, number>;

  const porSinal = new Map<string, { clientes: number; quantidade: number }>();
  for (const r of resumos)
    for (const s of r.sinais) {
      const atual = porSinal.get(s.codigo) ?? { clientes: 0, quantidade: 0 };
      porSinal.set(s.codigo, {
        clientes: atual.clientes + 1,
        quantidade: atual.quantidade + Math.max(1, s.quantidade),
      });
    }
  const sinais = [...porSinal.entries()]
    .map(([codigo, v]) => ({ codigo, ...v }))
    .sort((a, b) => b.quantidade - a.quantidade);
  const maior = Math.max(...sinais.map((s) => s.quantidade));

  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-base font-semibold">Saúde das parcerias</h2>
        <p className="text-sm text-muted-foreground">
          {resumos.length}{" "}
          {resumos.length === 1 ? "cliente com sinal" : "clientes com sinais"}{" "}
          de risco
        </p>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <ul className="grid grid-cols-3 gap-2">
            {NIVEIS.map((n) => {
              const v = VISUAL[n];
              return (
                <li
                  key={n}
                  className={cn("rounded-lg border px-3 py-3", v.tile)}
                >
                  <v.Icone className="size-4" aria-hidden="true" />
                  <div className="mt-1 text-3xl font-bold leading-none tabular-nums">
                    {porNivel[n]}
                  </div>
                  <div className="mt-1 text-xs font-medium">{v.curto}</div>
                </li>
              );
            })}
          </ul>
          <div
            className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={NIVEIS.map(
              (n) => `${porNivel[n]} ${VISUAL[n].curto.toLowerCase()}`,
            ).join(", ")}
          >
            {NIVEIS.filter((n) => porNivel[n] > 0).map((n) => (
              <span
                key={n}
                className={cn("h-full", VISUAL[n].barra)}
                style={{ flexGrow: porNivel[n] }}
              />
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            O que mais pesa
          </h3>
          <ul className="mt-2 space-y-2">
            {sinais.map((s) => {
              const Icone = ICONE_SINAL[s.codigo] ?? CircleAlert;
              return (
                <li
                  key={s.codigo}
                  className="grid grid-cols-[1.25rem_minmax(0,11rem)_minmax(0,1fr)_2rem] items-center gap-2 text-sm"
                >
                  <Icone
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {ROTULO_SINAL[s.codigo] ?? s.codigo}
                  </span>
                  <span className="h-2 rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-foreground/70"
                      style={{
                        width: `${Math.max(8, (s.quantidade / maior) * 100)}%`,
                      }}
                    />
                  </span>
                  <span className="text-right font-semibold tabular-nums">
                    {s.quantidade}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <ul className="mt-5 divide-y rounded-lg border">
        {resumos.map((r) => {
          const v = VISUAL[r.nivel];
          return (
            <li key={r.clienteId}>
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 basis-40 truncate font-semibold">
                    {r.cliente}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                      v.selo,
                    )}
                  >
                    <v.Icone className="size-3.5" aria-hidden="true" />
                    {ROTULO_RISCO[r.nivel]}
                  </span>
                  <span
                    className="flex w-28 items-center gap-2"
                    title={`${r.pontos} pontos de risco`}
                  >
                    <span className="h-1.5 flex-1 rounded-full bg-muted">
                      <span
                        className={cn("block h-full rounded-full", v.barra)}
                        style={{
                          width: `${Math.min(100, (r.pontos / TETO_PONTOS) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className="w-4 text-right text-xs font-semibold tabular-nums">
                      {r.pontos}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {r.sinais.map((s) => {
                      const Icone = ICONE_SINAL[s.codigo] ?? CircleAlert;
                      return (
                        <span
                          key={s.codigo}
                          title={ROTULO_SINAL[s.codigo] ?? s.codigo}
                          className="inline-flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-xs text-muted-foreground"
                        >
                          <Icone className="size-3.5" aria-hidden="true" />
                          <span className="font-semibold tabular-nums text-foreground">
                            {Math.max(1, s.quantidade)}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                  <ChevronDown
                    className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="space-y-2 border-t bg-muted/20 px-4 py-3 text-sm">
                  {r.sinais.map((s) => {
                    const Icone = ICONE_SINAL[s.codigo] ?? CircleAlert;
                    return (
                      <div key={s.codigo} className="flex items-start gap-2.5">
                        <Icone
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <p>
                          <span className="font-medium">{s.detalhe}.</span>{" "}
                          <span className="text-muted-foreground">
                            {O_QUE_FAZER[s.codigo]}
                          </span>
                        </p>
                      </div>
                    );
                  })}
                  <Link
                    href={`/clientes/${r.clienteId}`}
                    className="inline-block pt-1 text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Abrir {r.cliente}
                  </Link>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
