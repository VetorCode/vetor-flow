import { CalendarCheck, CheckCircle2, Clock, Lock, Timer } from "lucide-react";
import {
  dataHoraLegivel,
  decimal,
  destaques,
  numero,
  porcento,
  rotuloDoMes,
  segmentosDoMes,
  variacaoDoMes,
  type Relatorio,
} from "@/lib/relatorio";
import type { Identidade } from "@/lib/relatorio/identidade";
import {
  BarraSegmentada,
  BarrasHorizontais,
  ColunasMensais,
  Medidor,
  Tile,
  corDaSerie,
} from "./graficos";

function Cartao({
  titulo,
  subtitulo,
  children,
  className = "",
}: {
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={titulo}
      className={`flex flex-col gap-4 rounded-xl border bg-card p-5 ${className}`}
    >
      <header>
        <h2 className="text-[15px] font-semibold">{titulo}</h2>
        {subtitulo && (
          <p className="text-[13px] text-muted-foreground">{subtitulo}</p>
        )}
      </header>
      {children}
    </section>
  );
}

const ESTADO_ENTREGAVEL: Record<string, string> = {
  entregue: "Entregue",
  pendente: "Em andamento",
};

function dataCurta(iso: string | null) {
  if (!iso) return "sem prazo";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** O relatório mensal, desenhado como um painel: números, gráficos e um resumo em frases. */
export function PainelRelatorio({
  r,
  identidade,
}: {
  r: Relatorio;
  identidade?: Identidade | null;
}) {
  const P = identidade?.cliente.paleta;
  const A = identidade?.agencia.paleta;
  const imagemAgencia =
    identidade?.agencia.logo ?? identidade?.agencia.icone ?? null;
  const fundoDe = (f?: string) => (f && f !== "transparent" ? f : undefined);
  const fundoAgencia = fundoDe(
    identidade?.agencia.logo
      ? identidade.agencia.fundoLogo
      : identidade?.agencia.fundoIcone,
  );
  const fundoCliente = fundoDe(identidade?.cliente.fundoLogo);
  const t = r.totais;
  const v = variacaoDoMes(r);
  const pctAprov = porcento(t.aprovadas, t.total);
  const pctPrimeira = porcento(t.aprovadas_sem_ajuste, t.aprovadas);
  const segmentos = segmentosDoMes(t).map((s) => ({
    ...s,
    cor: corDaSerie(s.cor),
  }));
  const frases = destaques(r);
  const marcas = r.por_marca.map((m, i) => ({
    chave: m.marca,
    rotulo: m.marca,
    valor: m.total,
    cor: corDaSerie(Math.min(i + 1, 5)),
  }));

  return (
    <div
      className="relatorio flex flex-col gap-5"
      data-cor={P ? "cliente" : undefined}
      style={
        P
          ? ({
              "--cliente-cor": P.acento,
              "--cliente-cor-escuro": P.acentoEscuro,
            } as React.CSSProperties)
          : undefined
      }
    >
      <header
        className="flex flex-col gap-5 overflow-hidden rounded-2xl px-6 pt-5 pb-0"
        style={{
          backgroundColor: A?.capa ?? "var(--rel-marca)",
          color: A?.sobreCapa ?? "#ffffff",
        }}
      >
        {(imagemAgencia || identidade?.cliente.logo) && (
          <div className="flex items-center justify-between gap-3">
            {imagemAgencia ? (
              // eslint-disable-next-line @next/next/no-img-element -- logo da agência em data URL
              <img
                src={imagemAgencia}
                alt={`Logo de ${r.agencia ?? "a agência"}`}
                className="h-12 max-w-40 rounded-lg object-contain p-1.5"
                style={{ backgroundColor: fundoAgencia }}
              />
            ) : (
              <span />
            )}
            {identidade?.cliente.logo && (
              // eslint-disable-next-line @next/next/no-img-element -- logo do cliente em data URL
              <img
                src={identidade.cliente.logo}
                alt={`Logo de ${r.cliente.nome}`}
                className="h-12 max-w-40 rounded-lg object-contain p-1.5"
                style={{ backgroundColor: fundoCliente }}
              />
            )}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-widest uppercase opacity-85">
            Relatório mensal{r.agencia ? ` · ${r.agencia}` : ""}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">
            {r.cliente.nome}
          </h2>
          <p className="text-[15px] opacity-90">{rotuloDoMes(r.competencia)}</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[12px] font-medium text-slate-800">
            {r.fixado ? (
              <>
                <Lock className="size-3.5" aria-hidden="true" />
                Fechado em {dataHoraLegivel(r.gerado_em)}
              </>
            ) : (
              <>
                <Clock className="size-3.5" aria-hidden="true" />
                Em andamento · atualizado agora
              </>
            )}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="-mx-6 h-1"
          style={{ backgroundColor: P?.acento ?? "var(--rel-marca)" }}
        />
      </header>

      <section
        aria-label="Resumo do mês"
        className="rounded-xl border p-5"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--rel-marca) 9%, var(--card))",
        }}
      >
        <h2 className="mb-2 flex items-center gap-2 text-[15px] font-semibold text-accent-foreground">
          <CheckCircle2 className="size-4" aria-hidden="true" />O mês em resumo
        </h2>
        <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed">
          {frases.map((f) => (
            <li key={f} className="flex gap-2">
              <span
                aria-hidden="true"
                className="mt-2 size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--rel-marca)" }}
              />
              {f}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          rotulo="Peças do mês"
          valor={numero(t.total)}
          detalhe={
            t.canceladas > 0
              ? `${numero(t.canceladas)} cancelada${t.canceladas === 1 ? "" : "s"} fora da conta`
              : undefined
          }
          variacao={
            v.anterior > 0 || v.atual > 0
              ? {
                  texto:
                    v.diferenca === 0
                      ? "igual ao mês anterior"
                      : `${v.diferenca > 0 ? "+" : "−"}${numero(Math.abs(v.diferenca))} que no mês anterior`,
                  sentido:
                    v.diferenca > 0
                      ? "sobe"
                      : v.diferenca < 0
                        ? "desce"
                        : "igual",
                }
              : undefined
          }
        />
        <Tile
          rotulo="Posts aprovados no mês"
          valor={numero(t.aprovadas)}
          detalhe={
            pctAprov !== null
              ? `${pctAprov}% das ${numero(t.total)} peças`
              : "Nenhuma peça no mês"
          }
        />
        <Tile
          rotulo="Aprovadas de primeira"
          valor={pctPrimeira !== null ? `${pctPrimeira}%` : "—"}
          detalhe={
            pctPrimeira !== null
              ? `${numero(t.aprovadas_sem_ajuste)} sem pedido de ajuste`
              : "Ainda sem peças aprovadas"
          }
        />
        <Tile
          rotulo="Tempo de resposta"
          valor={
            r.tempo_resposta_dias !== null
              ? `${decimal(r.tempo_resposta_dias)} dias`
              : "—"
          }
          detalhe={
            r.tempo_resposta_dias !== null
              ? "média entre o envio e a resposta"
              : "Sem respostas neste mês"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Cartao
          titulo="Peças por mês"
          subtitulo="Últimos seis meses, sem as canceladas"
          className="lg:col-span-3"
        >
          <ColunasMensais dados={r.evolucao} atual={r.competencia} />
        </Cartao>
        <Cartao
          titulo="Onde estão as peças"
          subtitulo={`${numero(t.total)} ${t.total === 1 ? "peça" : "peças"} em ${rotuloDoMes(r.competencia)}`}
          className="lg:col-span-2"
        >
          {segmentos.length > 0 ? (
            <BarraSegmentada partes={segmentos} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhuma peça neste mês.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 border-t pt-4 text-[13px]">
            <div>
              <div className="text-muted-foreground">Rodadas de ajuste</div>
              <div className="text-lg font-semibold tabular-nums">
                {numero(t.rodadas)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">
                Acima do combinado ({numero(r.cliente.rodadas_incluidas)} por
                peça)
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {numero(t.pecas_acima_das_rodadas)}{" "}
                <span className="text-[13px] font-normal text-muted-foreground">
                  {t.pecas_acima_das_rodadas === 1 ? "peça" : "peças"}
                </span>
              </div>
            </div>
          </div>
        </Cartao>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {r.por_formato.length > 0 && (
          <Cartao titulo="O que foi produzido" subtitulo="Peças por formato">
            <BarrasHorizontais
              itens={r.por_formato.map((f) => ({
                rotulo: f.formato,
                valor: f.total,
                detalhe: `${f.aprovadas} aprovadas`,
              }))}
            />
          </Cartao>
        )}
        {marcas.length > 0 && (
          <Cartao titulo="Por marca" subtitulo="Peças de cada marca do cliente">
            <BarraSegmentada partes={marcas} />
          </Cartao>
        )}
      </div>

      {r.franquia && r.franquia.length > 0 && (
        <Cartao
          titulo="Contratado e usado"
          subtitulo="O que o contrato inclui em relação ao que já foi usado"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            {r.franquia.map((f) => (
              <Medidor
                key={`${f.formato}-${f.marca ?? ""}`}
                rotulo={f.marca ? `${f.formato} · ${f.marca}` : f.formato}
                usado={f.usado}
                total={f.contratado}
                excedente={f.excedente}
              />
            ))}
          </div>
        </Cartao>
      )}

      {r.entregaveis && r.entregaveis.length > 0 && (
        <Cartao
          titulo="Projeto: entregáveis"
          subtitulo={
            r.atrasos && r.atrasos.dias > 0
              ? `Cronograma deslocado em ${numero(r.atrasos.dias)} dias por atrasos no envio de materiais`
              : "Andamento dos entregáveis combinados"
          }
        >
          <ul className="flex flex-col divide-y">
            {r.entregaveis.map((e) => (
              <li
                key={`${e.contrato}-${e.titulo}`}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {e.estado === "entregue" ? (
                    <CheckCircle2
                      className="size-4 shrink-0"
                      style={{ color: "var(--rel-bom)" }}
                      aria-hidden="true"
                    />
                  ) : (
                    <Timer
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{e.titulo}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3 text-[13px] text-muted-foreground">
                  <CalendarCheck className="size-3.5" aria-hidden="true" />
                  {e.estado === "entregue"
                    ? `entregue${e.entregue_em ? ` em ${dataCurta(e.entregue_em)}` : ""}`
                    : `prazo ${dataCurta(e.prazo)}`}
                  <span className="w-24 text-right font-medium text-foreground">
                    {ESTADO_ENTREGAVEL[e.estado] ?? e.estado}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <details className="rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">
          Ver os números em tabela
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-96 text-left text-[13px]">
            <caption className="sr-only">
              Números de {rotuloDoMes(r.competencia)}
            </caption>
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1.5 pr-4 font-medium">Mês</th>
                <th className="py-1.5 pr-4 font-medium">Peças</th>
                <th className="py-1.5 font-medium">Aprovadas</th>
              </tr>
            </thead>
            <tbody>
              {r.evolucao.map((e) => (
                <tr key={e.competencia} className="border-t">
                  <td className="py-1.5 pr-4">{rotuloDoMes(e.competencia)}</td>
                  <td className="py-1.5 pr-4 tabular-nums">
                    {numero(e.total)}
                  </td>
                  <td className="py-1.5 tabular-nums">{numero(e.aprovadas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <footer className="flex items-center justify-center gap-2 pt-2 text-[12px] text-muted-foreground">
        Gerado pelo
        {/* eslint-disable-next-line @next/next/no-img-element -- marca do produto */}
        <img
          src="/marca/vetor-flow.png"
          alt="Vetor Flow"
          className="h-3.5 dark:hidden"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- marca do produto */}
        <img
          src="/marca/vetor-flow-branco.png"
          alt="Vetor Flow"
          className="hidden h-3.5 dark:block"
        />
      </footer>
    </div>
  );
}
