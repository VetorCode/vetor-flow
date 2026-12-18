import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ROTULO_COBRANCA_ITEM,
  agruparPorEtapa,
  totaisDaProposta,
  totalDoItem,
  valorFinalDaProposta,
  type AgruparPor,
  type BlocoProposta,
  type ItemProposta,
  type Pagamento,
} from "@/lib/propostas";

export type DadosApresentacao = {
  numero: number;
  titulo: string;
  destinatario: string;
  agencia: string;
  introducao: string | null;
  condicoes: string | null;
  pagamento: Pagamento;
  validade_ate: string | null;
  agrupar_por?: AgruparPor;
  blocos?: BlocoProposta[];
  itens: ItemProposta[];
};

/** A proposta como o cliente a vê: usada no link público e na versão para imprimir. */
export function ApresentacaoProposta({ d }: { d: DadosApresentacao }) {
  const itens = d.itens;
  const totais = totaisDaProposta(itens);
  const final = valorFinalDaProposta(itens);
  const grupos = agruparPorEtapa(itens);
  const pg = d.pagamento ?? {};
  const formas = [
    pg.avista?.ativo && {
      titulo: "À vista",
      detalhe: pg.avista.detalhe,
    },
    pg.parcelado?.ativo && {
      titulo: `Parcelado em ${pg.parcelado.parcelas ?? 1}x`,
      detalhe: pg.parcelado.detalhe,
    },
    pg.recorrente?.ativo && {
      titulo: "Recorrente (mensal)",
      detalhe: pg.recorrente.detalhe,
    },
  ].filter(Boolean) as { titulo: string; detalhe?: string }[];

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-1 border-b pb-5">
        <p className="text-sm font-medium text-muted-foreground">
          {d.agencia} · Proposta #{d.numero}
        </p>
        <h1 className="text-3xl font-bold tracking-tight">{d.titulo}</h1>
        <p className="text-base text-muted-foreground">
          Para {d.destinatario}
          {d.validade_ate ? ` · válida até ${dataBr(d.validade_ate)}` : ""}
        </p>
      </header>

      {d.introducao && (
        <p className="text-base leading-relaxed whitespace-pre-line">
          {d.introducao}
        </p>
      )}

      {(d.blocos ?? []).map((b, n) => (
        <section key={`b${n}`} className="relatorio-bloco flex flex-col gap-2">
          {b.titulo && (
            <h2 className="text-lg font-bold tracking-tight">{b.titulo}</h2>
          )}
          {b.corpo && (
            <p className="text-sm leading-relaxed whitespace-pre-line">
              {b.corpo}
            </p>
          )}
          {b.imagens.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {b.imagens.length} {b.imagens.length === 1 ? "imagem" : "imagens"}{" "}
              neste bloco (aparecem no link do cliente).
            </p>
          )}
        </section>
      ))}

      {grupos.map((g) => (
        <section key={g.etapa || "sem-etapa"} className="flex flex-col gap-3">
          {g.etapa && (
            <h2 className="text-lg font-bold tracking-tight">{g.etapa}</h2>
          )}
          {!g.etapa && grupos.length > 1 && (
            <h2 className="text-lg font-bold tracking-tight">
              Outros serviços
            </h2>
          )}
          {g.itens.map((i, n) => (
            <div
              key={`${i.titulo}-${n}`}
              className={`relatorio-bloco rounded-xl border p-4 ${i.incluido ? "" : "opacity-60"}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base font-semibold">
                  {i.titulo}
                  {!i.incluido && (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      opcional, fora do total
                    </span>
                  )}
                </h3>
                <p className="text-base font-semibold tabular-nums">
                  {dinheiro(totalDoItem(i) / 100)}
                  {i.periodicidade === "mensal" ? " /mês" : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {ROTULO_COBRANCA_ITEM[i.periodicidade]}
                {Number(i.quantidade) > 1
                  ? ` · ${i.quantidade} × ${dinheiro(Number(i.valor_unitario))}`
                  : ""}
                {i.prazo ? ` · prazo: ${i.prazo}` : ""}
              </p>
              {i.descricao && (
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">
                  {i.descricao}
                </p>
              )}
              {i.inclui.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {i.inclui.map((x, k) => (
                    <li key={k}>{x}</li>
                  ))}
                </ul>
              )}
              {(i.secoes ?? []).map((sc, k) => (
                <div key={k} className="mt-2 text-sm">
                  <p className="font-medium">{sc.titulo}</p>
                  {sc.texto && (
                    <p className="whitespace-pre-line text-muted-foreground">
                      {sc.texto}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}

      <section className="relatorio-bloco flex flex-col gap-1 rounded-xl bg-muted p-4">
        <h2 className="text-lg font-bold tracking-tight">Investimento</h2>
        {totais.mensal > 0 && (
          <p className="text-base">
            Recorrência: <strong>{dinheiro(totais.mensal)}</strong> por mês
          </p>
        )}
        {totais.unico > 0 && (
          <p className="text-base">
            Pagamento único: <strong>{dinheiro(totais.unico)}</strong>
          </p>
        )}
        {final && (
          <p className="mt-1 border-t pt-2 text-lg">
            Valor final: <strong>{dinheiro(final.total)}</strong>
            {final.meses > 0 && (
              <span className="text-sm text-muted-foreground">
                {" "}
                em {final.meses} {final.meses === 1 ? "mês" : "meses"}
              </span>
            )}
            {final.semPrazo > 0 && (
              <span className="block text-xs text-muted-foreground">
                Não inclui os serviços mensais sem prazo definido.
              </span>
            )}
          </p>
        )}
        {totais.mensal === 0 && totais.unico === 0 && (
          <p className="text-sm text-muted-foreground">A combinar.</p>
        )}
      </section>

      {(formas.length > 0 || d.condicoes) && (
        <section className="relatorio-bloco flex flex-col gap-2">
          <h2 className="text-lg font-bold tracking-tight">
            Pagamento e condições
          </h2>
          {formas.map((f) => (
            <p key={f.titulo} className="text-sm">
              <strong>{f.titulo}</strong>
              {f.detalhe ? `: ${f.detalhe}` : ""}
            </p>
          ))}
          {d.condicoes && (
            <p className="text-sm leading-relaxed whitespace-pre-line">
              {d.condicoes}
            </p>
          )}
        </section>
      )}
    </article>
  );
}
