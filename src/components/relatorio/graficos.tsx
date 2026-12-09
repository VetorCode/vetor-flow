import type { CSSProperties } from "react";
import {
  escalaDoEixo,
  mesCurto,
  numero,
  rotuloDoMes,
  situacaoDaFranquia,
  type Segmento,
} from "@/lib/relatorio";

/** Gráficos do relatório em HTML e SVG puros: sem biblioteca, leves e legíveis por leitor de tela. */

/** Cor da série na ordem fixa da paleta (1 a 5). */
export const corDaSerie = (n: number) => `var(--rel-s${n})`;

export function Tile({
  rotulo,
  valor,
  detalhe,
  variacao,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  /** Comparação com o mês anterior, já escrita ("+2 que em outubro"). */
  variacao?: { texto: string; sentido: "sobe" | "desce" | "igual" };
}) {
  const seta =
    variacao?.sentido === "sobe"
      ? "▲"
      : variacao?.sentido === "desce"
        ? "▼"
        : "■";
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
      <span className="text-[13px] text-muted-foreground">{rotulo}</span>
      <span className="text-[32px] leading-none font-semibold tracking-tight tabular-nums">
        {valor}
      </span>
      {detalhe && (
        <span className="text-[13px] text-muted-foreground">{detalhe}</span>
      )}
      {variacao && (
        <span className="text-[12px] font-medium text-muted-foreground">
          <span aria-hidden="true" className="mr-1 text-[10px]">
            {seta}
          </span>
          {variacao.texto}
        </span>
      )}
    </div>
  );
}

/** Peças por mês, últimos seis meses. O mês do relatório em destaque, os outros mais claros. */
export function ColunasMensais({
  dados,
  atual,
}: {
  dados: { competencia: string; total: number }[];
  atual: string;
}) {
  const L = 34;
  const R = 8;
  const T = 22;
  const B = 28;
  const W = 640;
  const H = 230;
  const { topo, marcas } = escalaDoEixo(
    Math.max(...dados.map((d) => d.total), 0),
  );
  const faixa = (W - L - R) / dados.length;
  const largura = Math.min(24, faixa * 0.5);
  const y = (v: number) => T + (H - T - B) * (1 - v / topo);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Peças por mês, de ${rotuloDoMes(dados[0]?.competencia ?? atual)} a ${rotuloDoMes(atual)}`}
      className="h-auto w-full"
    >
      {marcas.map((m) => (
        <g key={m}>
          <line
            x1={L}
            x2={W - R}
            y1={y(m)}
            y2={y(m)}
            style={{ stroke: "var(--border)" }}
            strokeWidth={1}
          />
          <text
            x={L - 8}
            y={y(m) + 4}
            textAnchor="end"
            fontSize={11}
            style={{ fill: "var(--muted-foreground)" }}
          >
            {m}
          </text>
        </g>
      ))}
      {dados.map((d, i) => {
        const x = L + faixa * i + (faixa - largura) / 2;
        const alto = Math.max(
          (H - T - B) * (d.total / topo),
          d.total > 0 ? 2 : 0,
        );
        const r = Math.min(4, alto);
        const base = y(0);
        const topoY = base - alto;
        const ehAtual = d.competencia === atual;
        const caminho = `M${x},${base} L${x},${topoY + r} Q${x},${topoY} ${x + r},${topoY} L${x + largura - r},${topoY} Q${x + largura},${topoY} ${x + largura},${topoY + r} L${x + largura},${base} Z`;
        return (
          <g key={d.competencia}>
            {d.total > 0 && (
              <path
                d={caminho}
                style={{
                  fill: "var(--rel-marca)",
                  opacity: ehAtual ? 1 : 0.4,
                }}
              >
                <title>{`${rotuloDoMes(d.competencia)}: ${numero(d.total)} ${d.total === 1 ? "peça" : "peças"}`}</title>
              </path>
            )}
            {ehAtual && (
              <text
                x={x + largura / 2}
                y={topoY - 6}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                style={{ fill: "var(--foreground)" }}
              >
                {numero(d.total)}
              </text>
            )}
            <text
              x={x + largura / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize={11}
              fontWeight={ehAtual ? 600 : 400}
              style={{
                fill: ehAtual ? "var(--foreground)" : "var(--muted-foreground)",
              }}
            >
              {mesCurto(d.competencia)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Barras horizontais: o nome à esquerda, o número na ponta da barra. */
export function BarrasHorizontais({
  itens,
}: {
  itens: { rotulo: string; valor: number; detalhe?: string }[];
}) {
  const maior = Math.max(...itens.map((i) => i.valor), 1);
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((i) => (
        <li
          key={i.rotulo}
          title={i.detalhe}
          className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]"
        >
          <span className="truncate" title={i.rotulo}>
            {i.rotulo}
          </span>
          <span className="flex items-center gap-2">
            <span
              className="h-3 rounded-r-[4px]"
              style={{
                width: `${Math.max((i.valor / maior) * 100, 2)}%`,
                backgroundColor: "var(--rel-marca)",
                maxWidth: "calc(100% - 2.5rem)",
              }}
            />
            <span className="text-[13px] font-semibold tabular-nums">
              {numero(i.valor)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Um todo repartido em partes, com legenda embaixo (a cor nunca é a única pista). */
export function BarraSegmentada({
  partes,
}: {
  partes: (Pick<Segmento, "chave" | "rotulo" | "valor"> & { cor: string })[];
}) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (total === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={partes.map((p) => `${p.rotulo}: ${p.valor}`).join(", ")}
        className="flex h-7 gap-0.5 overflow-hidden rounded-md"
      >
        {partes.map((p) => {
          const pct = (p.valor / total) * 100;
          return (
            <div
              key={p.chave}
              title={`${p.rotulo}: ${numero(p.valor)} (${Math.round(pct)}%)`}
              className="flex min-w-0 items-center rounded-[4px] px-2 text-[12px] font-semibold text-white"
              style={{ width: `${pct}%`, backgroundColor: p.cor }}
            >
              {pct >= 12 ? numero(p.valor) : null}
            </div>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
        {partes.map((p) => (
          <li key={p.chave} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: p.cor }}
            />
            <span>{p.rotulo}</span>
            <span className="font-semibold tabular-nums">
              {numero(p.valor)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Medidor da franquia: o preenchimento carrega a gravidade; o trilho é a cor da marca bem clara. */
export function Medidor({
  rotulo,
  usado,
  total,
  excedente,
}: {
  rotulo: string;
  usado: number;
  total: number;
  excedente: number;
}) {
  const situacao = situacaoDaFranquia({ contratado: total, usado, excedente });
  const pct = total > 0 ? Math.min((usado / total) * 100, 100) : 0;
  const cor =
    situacao === "excedeu"
      ? "var(--rel-grave)"
      : situacao === "atencao"
        ? "var(--rel-aviso)"
        : "var(--rel-marca)";
  const estilo: CSSProperties = { width: `${pct}%`, backgroundColor: cor };
  const nota =
    situacao === "excedeu"
      ? "Passou do contratado"
      : situacao === "atencao"
        ? "Perto do limite"
        : "Dentro do contratado";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">{rotulo}</span>
        <span className="shrink-0 text-[13px] tabular-nums">
          <strong className="font-semibold">{numero(usado)}</strong> de{" "}
          {numero(total)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${rotulo}: ${numero(usado)} de ${numero(total)}`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={usado}
        className="h-2 overflow-hidden rounded-full"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--rel-marca) 14%, transparent)",
        }}
      >
        <div className="h-full rounded-full" style={estilo} />
      </div>
      <span className="text-[12px] text-muted-foreground">{nota}</span>
    </div>
  );
}
