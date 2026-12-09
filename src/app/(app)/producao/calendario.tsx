import Link from "next/link";
import { CalendarHeart, ChevronLeft, ChevronRight } from "lucide-react";
import { mapaDeDiasEspeciais } from "@/lib/feriados";
import {
  CALENDARIO_POR,
  enderecoProducao,
  gradeDoMes,
  nomeDoMes,
  somarMeses,
  type CalendarioPor,
  type Filtros,
} from "@/lib/producao";
import { cn } from "@/lib/utils";
import type { PecaProducao } from "./dados";
import type { DataDoCalendario } from "./datas";
import { corDaEtapa } from "./comum";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const POR_DIA = 3;

function dataDaPeca(p: PecaProducao, por: CalendarioPor) {
  return por === "pub" ? p.dataPublicacao : p.etapaPrazo;
}

function Chip({ p }: { p: PecaProducao }) {
  return (
    <Link
      href={`/pedidos/${p.pedidoId}`}
      title={`${p.titulo} · ${p.cliente} · ${p.etapa}${p.tema ? ` · ${p.tema}` : ""}`}
      style={p.temaCor ? { borderLeft: `3px solid ${p.temaCor}` } : undefined}
      className={cn(
        "block truncate rounded px-1.5 py-0.5 text-[11px] leading-tight hover:brightness-95",
        corDaEtapa(p.etapaTipo, p.status),
      )}
    >
      <span className="font-semibold">{p.cliente.split(" ")[0]}</span> ·{" "}
      {p.titulo}
    </Link>
  );
}

function ChipData({ d }: { d: DataDoCalendario }) {
  return (
    <Link
      href={`/clientes/${d.clienteId}/datas`}
      title={`Data comemorativa: ${d.titulo} · ${d.cliente}`}
      className="flex items-center gap-1 truncate rounded bg-violet-100 px-1.5 py-0.5 text-[11px] leading-tight text-violet-900 hover:brightness-95"
    >
      <CalendarHeart className="size-3 shrink-0" aria-hidden />
      <span className="truncate">
        <span className="font-semibold">{d.cliente.split(" ")[0]}</span> ·{" "}
        {d.titulo}
      </span>
    </Link>
  );
}

export function Calendario({
  pecas,
  datas,
  f,
  mes,
  hoje,
}: {
  pecas: PecaProducao[];
  datas: DataDoCalendario[];
  f: Filtros;
  mes: string;
  hoje: string;
}) {
  const semanas = gradeDoMes(mes);
  const anos = [
    ...new Set(semanas.flat().map((d) => Number(d.data.slice(0, 4)))),
  ];
  const especiais = mapaDeDiasEspeciais(anos);
  const datasPorDia = new Map<string, DataDoCalendario[]>();
  for (const d of datas)
    datasPorDia.set(d.data, [...(datasPorDia.get(d.data) ?? []), d]);
  const porDia = new Map<string, PecaProducao[]>();
  const semData: PecaProducao[] = [];
  for (const p of pecas) {
    const d = dataDaPeca(p, f.cal);
    if (!d) semData.push(p);
    else porDia.set(d, [...(porDia.get(d) ?? []), p]);
  }
  const mesHoje = hoje.slice(0, 7);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Link
            href={enderecoProducao(f, { mes: somarMeses(mes, -1) })}
            aria-label="Mês anterior"
            className="flex size-9 items-center justify-center rounded-md border bg-card hover:bg-muted"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <Link
            href={enderecoProducao(f, { mes: somarMeses(mes, 1) })}
            aria-label="Próximo mês"
            className="flex size-9 items-center justify-center rounded-md border bg-card hover:bg-muted"
          >
            <ChevronRight className="size-4" />
          </Link>
          {mes !== mesHoje && (
            <Link
              href={enderecoProducao(f, { mes: null })}
              className="ml-1 h-9 rounded-md border bg-card px-3 text-sm leading-9 hover:bg-muted"
            >
              Hoje
            </Link>
          )}
        </div>
        <h2 className="flex-1 text-lg font-semibold first-letter:uppercase">
          {nomeDoMes(mes)}
        </h2>
        <nav
          aria-label="Mostrar por"
          className="flex gap-1 rounded-lg border bg-card p-1 text-sm"
        >
          {(Object.keys(CALENDARIO_POR) as CalendarioPor[]).map((c) => (
            <Link
              key={c}
              href={enderecoProducao(f, { cal: c })}
              aria-current={f.cal === c ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1",
                f.cal === c
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {CALENDARIO_POR[c]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <div className="grid min-w-[760px] grid-cols-7 border-b bg-muted/40 text-center text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {DIAS.map((d) => (
            <div key={d} className="py-2">
              {d}
            </div>
          ))}
        </div>
        {semanas.map((semana) => (
          <div
            key={semana[0].data}
            className="grid min-w-[760px] grid-cols-7 border-b last:border-0"
          >
            {semana.map((dia, coluna) => {
              const itens = porDia.get(dia.data) ?? [];
              const ehHoje = dia.data === hoje;
              const fimDeSemana = coluna === 0 || coluna === 6;
              const especial = especiais.get(dia.data);
              const feriado = especial?.tipo === "feriado";
              return (
                <div
                  key={dia.data}
                  className={cn(
                    "min-h-28 border-r p-1.5 last:border-r-0",
                    fimDeSemana && "bg-slate-100/80",
                    feriado && "bg-rose-50",
                    !dia.doMes && "opacity-60",
                  )}
                >
                  <div className="mb-1 flex items-start gap-1">
                    <div
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs",
                        ehHoje
                          ? "bg-primary font-semibold text-primary-foreground"
                          : feriado
                            ? "font-semibold text-rose-700"
                            : fimDeSemana
                              ? "text-muted-foreground"
                              : "text-foreground",
                      )}
                    >
                      {Number(dia.data.slice(8))}
                    </div>
                    {especial && (
                      <span
                        title={
                          especial.tipo === "feriado"
                            ? `Feriado nacional: ${especial.nome}`
                            : `Ponto facultativo: ${especial.nome}`
                        }
                        className={cn(
                          "mt-0.5 truncate text-[10px] leading-tight font-medium",
                          feriado ? "text-rose-700" : "text-amber-700",
                        )}
                      >
                        {especial.nome}
                      </span>
                    )}
                  </div>
                  <ul className="flex flex-col gap-1">
                    {(datasPorDia.get(dia.data) ?? []).map((d) => (
                      <li key={d.id}>
                        <ChipData d={d} />
                      </li>
                    ))}
                    {itens.slice(0, POR_DIA).map((p) => (
                      <li key={p.id}>
                        <Chip p={p} />
                      </li>
                    ))}
                    {itens.length > POR_DIA && (
                      <li>
                        <details>
                          <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
                            +{itens.length - POR_DIA} mais
                          </summary>
                          <ul className="mt-1 flex flex-col gap-1">
                            {itens.slice(POR_DIA).map((p) => (
                              <li key={p.id}>
                                <Chip p={p} />
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {semData.length > 0 && (
        <section aria-label="Sem data" className="rounded-xl border bg-card">
          <h3 className="border-b px-4 py-2.5 text-sm font-semibold">
            {f.cal === "pub" ? "Sem data de publicação" : "Sem prazo na etapa"}{" "}
            ({semData.length})
          </h3>
          <ul className="flex flex-wrap gap-2 p-3">
            {semData.slice(0, 40).map((p) => (
              <li key={p.id} className="max-w-60">
                <Chip p={p} />
              </li>
            ))}
          </ul>
          {semData.length > 40 && (
            <p className="px-4 pb-3 text-xs text-muted-foreground">
              e mais {semData.length - 40}. Use os filtros para refinar.
            </p>
          )}
        </section>
      )}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block size-3 rounded-sm border bg-slate-100"
            aria-hidden
          />{" "}
          Fim de semana
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block size-3 rounded-sm border border-rose-200 bg-rose-50"
            aria-hidden
          />{" "}
          Feriado nacional
        </span>
        <span className="flex items-center gap-1.5">
          <span className="font-medium text-amber-700">Nome em laranja</span>{" "}
          ponto facultativo (não pula prazo)
        </span>
        <span className="flex items-center gap-1.5">
          <CalendarHeart className="size-3 text-violet-700" aria-hidden /> Data
          comemorativa do cliente
        </span>
      </p>
      <p className="text-xs text-muted-foreground">
        Mostrando por {CALENDARIO_POR[f.cal].toLowerCase()}.{" "}
        {f.cal === "pub"
          ? "Publicações do mês na grade."
          : `Prazos de ${nomeDoMes(mes)} na grade.`}
      </p>
    </div>
  );
}
