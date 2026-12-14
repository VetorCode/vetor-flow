import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { BotaoPdf } from "@/components/botao-pdf";
import type { DadosApresentacao } from "@/components/apresentacao-proposta";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ROTULO_COBRANCA_ITEM,
  agruparPorEtapa,
  totaisDaProposta,
  totalDoItem,
  valorFinalDaProposta,
  type ItemProposta,
} from "@/lib/propostas";

const VERDE = "#00FF85";
const CIANO = "#00D2FF";

function Rotulo({ children }: { children: ReactNode }) {
  return (
    <p
      className="text-[11px] font-light tracking-[0.4em] uppercase"
      style={{ color: VERDE }}
    >
      {children}
    </p>
  );
}

/** Três traços coloridos que separam as seções (assinatura visual do link). */
function Barra({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`mx-auto flex h-px w-40 ${className}`}
      style={{
        background: `linear-gradient(90deg, transparent, ${CIANO}, ${VERDE}, transparent)`,
      }}
    />
  );
}

function Fundo() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#05080A] print:hidden"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 85% 0%, rgba(0,132,119,0.28) 0%, transparent 55%)," +
            "radial-gradient(ellipse 90% 70% at 50% 55%, rgba(11,34,35,0.9) 0%, transparent 70%)," +
            "radial-gradient(ellipse 70% 60% at 8% 100%, rgba(10,37,64,0.55) 0%, transparent 60%)",
        }}
      />
      <div
        className="absolute top-1/4 -left-40 h-[60vh] w-[60vh] rounded-full opacity-20 blur-[120px]"
        style={{
          background: `radial-gradient(circle, ${CIANO} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute -right-48 bottom-0 h-[55vh] w-[55vh] rounded-full opacity-15 blur-[130px]"
        style={{
          background: `radial-gradient(circle, ${VERDE} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,210,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(0,210,255,0.4) 1px, transparent 1px)",
          backgroundSize: "80px 80px",
          maskImage:
            "radial-gradient(ellipse 70% 60% at 50% 40%, black 0%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 70% 60% at 50% 40%, black 0%, transparent 75%)",
        }}
      />
    </div>
  );
}

/** "O que inclui": poucos itens viram lista; muitos viram cartões lado a lado. */
function Inclui({ itens }: { itens: string[] }) {
  if (itens.length === 0) return null;
  if (itens.length >= 5)
    return (
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {itens.map((x, k) => (
          <li
            key={k}
            className="flex items-start gap-3 rounded-lg border bg-white/[0.03] p-4 text-sm font-light text-white/75"
            style={{ borderColor: `${VERDE}30` }}
          >
            <Check
              className="mt-0.5 size-4 shrink-0"
              style={{ color: VERDE }}
              aria-hidden="true"
            />
            {x}
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="mt-6 space-y-3">
      {itens.map((x, k) => (
        <li
          key={k}
          className="flex items-start gap-3 text-sm font-light text-white/75 md:text-base"
        >
          <Check
            className="mt-1 size-4 shrink-0"
            style={{ color: VERDE }}
            aria-hidden="true"
          />
          {x}
        </li>
      ))}
    </ul>
  );
}

function Servico({ i, n }: { i: ItemProposta; n: number }) {
  return (
    <article
      className={`pv-bloco rounded-2xl border bg-white/[0.025] p-6 md:p-9 ${i.incluido ? "" : "opacity-60"}`}
      style={{ borderColor: "rgba(255,255,255,0.08)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex gap-4">
          <span
            className="font-heading text-2xl font-bold opacity-70"
            style={{ color: VERDE }}
          >
            {String(n + 1).padStart(2, "0")}
          </span>
          <div>
            <h3 className="font-heading text-xl font-bold text-white md:text-2xl">
              {i.titulo}
            </h3>
            <p className="mt-1 text-xs font-light tracking-wide text-white/45">
              {ROTULO_COBRANCA_ITEM[i.periodicidade]}
              {Number(i.quantidade) > 1
                ? ` · ${i.quantidade} × ${dinheiro(Number(i.valor_unitario))}`
                : ""}
              {i.prazo ? ` · prazo: ${i.prazo}` : ""}
              {!i.incluido ? " · opcional, fora do total" : ""}
            </p>
          </div>
        </div>
        <p className="font-heading text-2xl font-bold tabular-nums text-white">
          {dinheiro(totalDoItem(i) / 100)}
          {i.periodicidade === "mensal" && (
            <span className="text-sm font-light text-white/50"> /mês</span>
          )}
        </p>
      </div>
      {i.descricao && (
        <p className="mt-6 text-base leading-[1.9] font-light whitespace-pre-line text-white/70">
          {i.descricao}
        </p>
      )}
      <Inclui itens={i.inclui} />
    </article>
  );
}

/** A proposta como o cliente a vê no link: escura, com respiro, destaque no investimento. */
export function PropostaVisual({
  d,
  logo,
}: {
  d: DadosApresentacao;
  logo: ReactNode;
}) {
  const totais = totaisDaProposta(d.itens);
  const final = valorFinalDaProposta(d.itens);
  const grupos = agruparPorEtapa(d.itens);
  const pg = d.pagamento ?? {};
  const formas = [
    pg.avista?.ativo && {
      titulo: "Pagamento à vista",
      detalhe: pg.avista.detalhe,
    },
    pg.parcelado?.ativo && {
      titulo: `Parcelamento em ${pg.parcelado.parcelas ?? 1}×`,
      detalhe: pg.parcelado.detalhe,
    },
    pg.recorrente?.ativo && {
      titulo: "Recorrência mensal",
      detalhe: pg.recorrente.detalhe,
    },
  ].filter(Boolean) as { titulo: string; detalhe?: string }[];
  let contador = 0;

  return (
    <div className="proposta-visual relative min-h-dvh overflow-x-clip text-white">
      <Fundo />

      <header className="relative flex min-h-[88svh] flex-col items-center justify-center px-6 py-20 text-center">
        <div className="pv-subir mb-14 inline-flex rounded-xl bg-white px-5 py-3">
          {logo}
        </div>
        <div className="pv-subir" style={{ animationDelay: "0.2s" }}>
          <Rotulo>Proposta #{d.numero}</Rotulo>
          <p className="mt-8 text-sm font-light tracking-[0.35em] text-white/40 uppercase md:text-base">
            Preparada para
          </p>
          <h1 className="mt-4 font-heading text-4xl leading-tight font-bold tracking-[0.06em] break-words uppercase sm:text-5xl md:text-7xl">
            {d.destinatario}
          </h1>
          <p className="mx-auto mt-8 max-w-2xl font-heading text-xl font-light text-white/80 md:text-2xl">
            {d.titulo}
          </p>
          {d.validade_ate && (
            <p className="mt-6 text-xs font-light tracking-[0.3em] text-white/40 uppercase">
              Válida até {dataBr(d.validade_ate)}
            </p>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pv-sem-impressao absolute bottom-10 left-1/2 h-10 w-px -translate-x-1/2 opacity-60"
          style={{
            background: `linear-gradient(to bottom, transparent, ${CIANO}, transparent)`,
          }}
        />
      </header>

      <main className="relative mx-auto flex max-w-4xl flex-col gap-24 px-6 pb-24 md:gap-32">
        {d.introducao && (
          <section className="pv-bloco text-center">
            <Barra className="mb-12" />
            <Rotulo>Nossa leitura</Rotulo>
            <p className="mx-auto mt-8 max-w-2xl text-lg leading-[1.9] font-light whitespace-pre-line text-white/75 md:text-xl">
              {d.introducao}
            </p>
          </section>
        )}

        {grupos.map((g) => (
          <section key={g.etapa || "sem-etapa"} className="flex flex-col gap-6">
            <div className="text-center">
              <Barra className="mb-12" />
              <Rotulo>
                {g.etapa ||
                  (grupos.length > 1 ? "Outros serviços" : "A proposta")}
              </Rotulo>
            </div>
            {g.itens.map((i) => (
              <Servico key={`${i.titulo}-${contador}`} i={i} n={contador++} />
            ))}
          </section>
        ))}

        <section className="pv-bloco text-center">
          <Barra className="mb-12" />
          <Rotulo>Investimento</Rotulo>
          <div
            className="mx-auto mt-10 max-w-2xl rounded-2xl border p-8 text-left md:p-12"
            style={{
              borderColor: `${VERDE}33`,
              background: `${VERDE}08`,
            }}
          >
            {totais.mensal > 0 && (
              <div>
                <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                  Recorrência
                </p>
                <p className="mt-2 font-heading text-4xl font-bold tracking-tight tabular-nums md:text-5xl">
                  {dinheiro(totais.mensal)}
                  <span className="text-lg font-light text-white/50">
                    {" "}
                    /mês
                  </span>
                </p>
              </div>
            )}
            {totais.unico > 0 && (
              <div className={totais.mensal > 0 ? "mt-8" : ""}>
                <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                  Pagamento único
                </p>
                <p className="mt-2 font-heading text-3xl font-bold tracking-tight tabular-nums md:text-4xl">
                  {dinheiro(totais.unico)}
                </p>
              </div>
            )}
            {totais.mensal === 0 && totais.unico === 0 && (
              <p className="text-lg font-light text-white/70">A combinar.</p>
            )}
            {final && (
              <div className="mt-8 border-t border-white/10 pt-6">
                <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                  Valor final
                  {final.meses > 0 &&
                    ` · ${final.meses} ${final.meses === 1 ? "mês" : "meses"}`}
                </p>
                <p
                  className="mt-2 font-heading text-4xl font-bold tabular-nums md:text-5xl"
                  style={{ color: VERDE }}
                >
                  {dinheiro(final.total)}
                </p>
                {final.semPrazo > 0 && (
                  <p className="mt-2 text-xs font-light text-white/45">
                    Não inclui os serviços mensais sem prazo definido.
                  </p>
                )}
              </div>
            )}
            {formas.length > 0 && (
              <ul className="mt-8 space-y-4 border-t border-white/10 pt-6">
                {formas.map((f) => (
                  <li key={f.titulo} className="flex items-start gap-3">
                    <Check
                      className="mt-1 size-4 shrink-0"
                      style={{ color: VERDE }}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-medium md:text-base">
                        {f.titulo}
                      </p>
                      {f.detalhe && (
                        <p className="mt-0.5 text-xs font-light text-white/50 md:text-sm">
                          {f.detalhe}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {d.condicoes && (
              <p className="mt-8 border-t border-white/10 pt-6 text-xs leading-relaxed font-light whitespace-pre-line text-white/50 md:text-sm">
                {d.condicoes}
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="relative px-6 py-24 text-center">
        <Barra className="mb-10" />
        <p className="text-[10px] font-light tracking-[0.4em] text-white/35 uppercase">
          {d.agencia}
        </p>
        <BotaoPdf className="pv-sem-impressao mt-8 inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm text-white/80 transition hover:border-white/40 hover:text-white" />
      </footer>
    </div>
  );
}
