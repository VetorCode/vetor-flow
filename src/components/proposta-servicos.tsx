"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { dinheiro } from "@/lib/contratos";
import {
  ROTULO_COBRANCA_ITEM,
  agruparServicos,
  totaisDaProposta,
  totalDoItem,
  valorFinalDaProposta,
  type AgruparPor,
  type ItemProposta,
  type Pagamento,
} from "@/lib/propostas";

const VERDE = "#00FF85";
const CORES = [
  "#F5B84B",
  "#E0566B",
  "#00D2FF",
  "#00FF85",
  "#B388FF",
  "#FF8A50",
];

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

function Barra() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto mb-12 flex h-px w-40"
      style={{
        background: `linear-gradient(90deg, transparent, #00D2FF, ${VERDE}, transparent)`,
      }}
    />
  );
}

function Preco({ i, cor }: { i: ItemProposta; cor?: string }) {
  return (
    <div className="shrink-0 text-right">
      <p
        className="font-heading text-xl font-bold tabular-nums md:text-2xl"
        style={{ color: cor ?? "#fff" }}
      >
        {totalDoItem(i) === 0 ? "A orçar" : dinheiro(totalDoItem(i) / 100)}
        {i.periodicidade === "mensal" && totalDoItem(i) > 0 && (
          <span className="text-sm font-light text-white/50"> /mês</span>
        )}
      </p>
      <p className="mt-1 text-[10px] font-light tracking-[0.25em] text-white/40 uppercase">
        {i.periodicidade === "mensal"
          ? "Recorrência mensal"
          : "Pagamento único"}
      </p>
    </div>
  );
}

function Sanfona({
  aberto,
  onAlternar,
  cabeca,
  children,
  className = "",
  style,
}: {
  aberto: boolean;
  onAlternar: () => void;
  cabeca: ReactNode;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={className} style={style}>
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between gap-4 text-left"
      >
        <span className="min-w-0 flex-1">{cabeca}</span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-white/50 transition-transform ${aberto ? "rotate-180" : ""}`}
        />
      </button>
      {aberto && <div>{children}</div>}
    </div>
  );
}

/** Serviços da proposta (por etapa, tipo ou sem grupo), com seleção e investimento recalculado. */
export function ServicosDaProposta({
  itens,
  agruparPor,
  pagamento,
  condicoes,
}: {
  itens: ItemProposta[];
  agruparPor: AgruparPor;
  pagamento: Pagamento;
  condicoes: string | null;
}) {
  // quais serviços entram na conta (o cliente pode marcar e desmarcar para simular)
  const [marcados, setMarcados] = useState<boolean[]>(() =>
    itens.map((i) => i.incluido),
  );
  const grupos = useMemo(() => {
    const com = itens.map((i, n) => ({ ...i, n }));
    return agruparServicos(com, agruparPor);
  }, [itens, agruparPor]);
  const [abertos, setAbertos] = useState<Set<string>>(
    () => new Set(grupos.length === 1 ? ["g:0"] : []),
  );
  const [imprimindo, setImprimindo] = useState(false);

  // no PDF tudo aparece aberto
  useEffect(() => {
    const antes = () => setImprimindo(true);
    const depois = () => setImprimindo(false);
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", depois);
    };
  }, []);

  const alternar = (chave: string) =>
    setAbertos((s) => {
      const nova = new Set(s);
      if (nova.has(chave)) nova.delete(chave);
      else nova.add(chave);
      return nova;
    });
  const aberto = (chave: string) => imprimindo || abertos.has(chave);

  const atuais = itens.map((i, n) => ({
    ...i,
    incluido: marcados[n] ?? false,
  }));
  const totais = totaisDaProposta(atuais);
  const final = valorFinalDaProposta(atuais);
  const quantos = atuais.filter((i) => i.incluido).length;
  const pg = pagamento ?? {};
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
    <>
      <section className="flex flex-col gap-5">
        <div className="text-center">
          <Barra />
          <Rotulo>Serviços</Rotulo>
        </div>
        <div className="pv-sem-impressao flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4 text-sm font-light text-white/60">
          <span>
            Marque os serviços que deseja incluir. O investimento é recalculado
            na hora.
          </span>
          <span
            className="shrink-0 text-[11px] font-bold tracking-[0.25em] uppercase"
            style={{ color: VERDE }}
          >
            {quantos} de {itens.length} serviços
          </span>
        </div>

        {grupos.map((g, gi) => {
          const cor = CORES[gi % CORES.length]!;
          const chaveG = `g:${gi}`;
          const sel = g.itens.filter((i) => marcados[i.n]);
          const tg = totaisDaProposta(
            sel.map((i) => ({ ...i, incluido: true })),
          );
          const corpo = g.itens.map((i) => {
            const numero = contador++;
            const chaveI = `i:${i.n}`;
            const ativo = marcados[i.n] ?? false;
            return (
              <div
                key={i.n}
                className={`rounded-xl border bg-white/[0.03] p-4 md:p-5 ${ativo ? "" : "opacity-60"}`}
                style={{
                  borderColor: "rgba(255,255,255,0.08)",
                  borderLeft: `3px solid ${cor}`,
                }}
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={ativo}
                    aria-label={`Incluir ${i.titulo}`}
                    onClick={() =>
                      setMarcados((m) => m.map((x, k) => (k === i.n ? !x : x)))
                    }
                    className="pv-sem-impressao mt-1 flex size-5 shrink-0 items-center justify-center rounded border"
                    style={{
                      borderColor: ativo ? VERDE : "rgba(255,255,255,0.3)",
                      background: ativo ? VERDE : "transparent",
                    }}
                  >
                    {ativo && (
                      <Check
                        className="size-3.5 text-black"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <Sanfona
                    className="min-w-0 flex-1"
                    aberto={aberto(chaveI)}
                    onAlternar={() => alternar(chaveI)}
                    cabeca={
                      <span className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                        <span className="min-w-0">
                          <span className="block text-[10px] font-light tracking-[0.3em] text-white/45 uppercase">
                            Serviço {String(numero + 1).padStart(2, "0")}
                          </span>
                          <span className="mt-1 block font-heading text-base font-bold tracking-[0.04em] break-words uppercase md:text-lg">
                            {i.titulo}
                          </span>
                        </span>
                        <Preco i={i} cor={ativo ? VERDE : undefined} />
                      </span>
                    }
                  >
                    <div className="mt-5 flex flex-col gap-5">
                      {i.descricao && (
                        <div>
                          <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                            Descrição
                          </p>
                          <p className="mt-3 text-base leading-[1.9] font-light whitespace-pre-line text-white/70">
                            {i.descricao}
                          </p>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-10 gap-y-3 border-t border-white/10 pt-4 text-sm">
                        {i.prazo && (
                          <div>
                            <p className="text-[10px] font-light tracking-[0.3em] text-white/40 uppercase">
                              Prazo
                            </p>
                            <p className="mt-1 font-medium">{i.prazo}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-[10px] font-light tracking-[0.3em] text-white/40 uppercase">
                            {ROTULO_COBRANCA_ITEM[i.periodicidade]}
                            {Number(i.quantidade) > 1
                              ? ` · ${i.quantidade} × ${dinheiro(Number(i.valor_unitario))}`
                              : ""}
                          </p>
                          <p
                            className="mt-1 font-medium"
                            style={{ color: VERDE }}
                          >
                            {totalDoItem(i) === 0
                              ? "A orçar"
                              : dinheiro(totalDoItem(i) / 100)}
                            {i.periodicidade === "mensal" && totalDoItem(i) > 0
                              ? " /mês"
                              : ""}
                          </p>
                        </div>
                      </div>
                      {i.inclui.length > 0 && (
                        <ul className="space-y-2">
                          {i.inclui.map((x, k) => (
                            <li
                              key={k}
                              className="flex items-start gap-3 text-sm font-light text-white/75"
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
                      )}
                      {(i.secoes?.length ?? 0) > 0 && (
                        <div>
                          <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                            Seções do serviço
                          </p>
                          <div className="mt-3 space-y-3">
                            {i.secoes!.map((s, k) => {
                              const chaveS = `s:${i.n}:${k}`;
                              return (
                                <Sanfona
                                  key={k}
                                  aberto={aberto(chaveS)}
                                  onAlternar={() => alternar(chaveS)}
                                  className="rounded-lg border bg-black/30 px-5 py-4"
                                  style={{
                                    borderColor: "rgba(0,255,133,0.25)",
                                  }}
                                  cabeca={
                                    <span className="text-sm font-medium">
                                      {s.titulo}
                                    </span>
                                  }
                                >
                                  {s.texto && (
                                    <p className="mt-3 text-sm leading-[1.8] font-light whitespace-pre-line text-white/70">
                                      {s.texto}
                                    </p>
                                  )}
                                </Sanfona>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </Sanfona>
                </div>
              </div>
            );
          });

          const total = (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4">
              <span className="text-[10px] font-light tracking-[0.3em] text-white/40 uppercase">
                Total do grupo
              </span>
              <span className="flex flex-wrap items-baseline gap-x-5 text-sm">
                {tg.unico > 0 && (
                  <span>
                    <span className="mr-2 text-[10px] tracking-[0.25em] text-white/40 uppercase">
                      Único
                    </span>
                    <strong className="font-heading text-base tabular-nums">
                      {dinheiro(tg.unico)}
                    </strong>
                  </span>
                )}
                {tg.mensal > 0 && (
                  <span>
                    <span className="mr-2 text-[10px] tracking-[0.25em] text-white/40 uppercase">
                      Mensal
                    </span>
                    <strong
                      className="font-heading text-base tabular-nums"
                      style={{ color: cor }}
                    >
                      {dinheiro(tg.mensal)}/mês
                    </strong>
                  </span>
                )}
                {tg.unico === 0 && tg.mensal === 0 && (
                  <span className="text-white/40">—</span>
                )}
              </span>
            </div>
          );

          if (!g.nome && grupos.length === 1)
            return (
              <div key="unico" className="flex flex-col gap-4">
                {corpo}
              </div>
            );
          return (
            <Sanfona
              key={g.nome || "sem-grupo"}
              aberto={aberto(chaveG)}
              onAlternar={() => alternar(chaveG)}
              className="rounded-2xl border bg-white/[0.02] p-5 md:p-6"
              style={{ borderColor: `${cor}40` }}
              cabeca={
                <span className="flex items-center gap-4">
                  <span
                    className="h-9 w-1 rounded-full"
                    style={{ background: cor }}
                    aria-hidden="true"
                  />
                  <span>
                    <span
                      className="block font-heading text-sm font-bold tracking-[0.22em] uppercase"
                      style={{ color: cor }}
                    >
                      {g.nome ||
                        (grupos.length > 1 ? "Outros serviços" : "Serviços")}
                    </span>
                    <span className="mt-1 block text-[10px] font-light tracking-[0.3em] text-white/40 uppercase">
                      {g.itens.length}{" "}
                      {g.itens.length === 1 ? "serviço" : "serviços"}
                    </span>
                  </span>
                </span>
              }
            >
              <div className="mt-5 flex flex-col gap-4">
                {corpo}
                {total}
              </div>
            </Sanfona>
          );
        })}
      </section>

      <section className="pv-bloco text-center">
        <Barra />
        <Rotulo>Investimento</Rotulo>
        <div
          className="mx-auto mt-10 max-w-2xl rounded-2xl border p-8 text-left md:p-12"
          style={{ borderColor: `${VERDE}33`, background: `${VERDE}08` }}
        >
          {totais.mensal > 0 && (
            <div>
              <p className="text-[10px] font-light tracking-[0.35em] text-white/40 uppercase">
                Recorrência mensal
              </p>
              <p className="mt-2 font-heading text-4xl font-bold tracking-tight tabular-nums md:text-5xl">
                {dinheiro(totais.mensal)}
                <span className="text-lg font-light text-white/50"> /mês</span>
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
          {condicoes && (
            <p className="mt-8 border-t border-white/10 pt-6 text-xs leading-relaxed font-light whitespace-pre-line text-white/50 md:text-sm">
              {condicoes}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
