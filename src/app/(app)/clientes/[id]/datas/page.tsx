import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import {
  ANTECEDENCIAS,
  NOMES_MES,
  inicioDoLembrete,
  proximaOcorrencia,
  type DataComemorativa,
} from "@/lib/feriados";
import { hojeIso } from "@/lib/pedidos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { removerDataComemorativa, salvarDataComemorativa } from "../../actions";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Datas comemorativas do cliente" };

type Data = DataComemorativa & { observacao: string | null };

const seletor = "h-9 rounded-md border border-input bg-card px-2 text-sm";
const dataBr = (iso: string) => iso.split("-").reverse().join("/");

function Campos({
  d,
  prefixo,
  anoAtual,
}: {
  d?: Data;
  prefixo: string;
  anoAtual: number;
}) {
  return (
    <>
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-titulo`}
          className="text-xs text-muted-foreground"
        >
          Data
        </label>
        <Input
          id={`${prefixo}-titulo`}
          name="titulo"
          defaultValue={d?.titulo}
          required
          maxLength={120}
          placeholder="Dia do Agricultor"
          className="h-9"
        />
      </div>
      <div className="flex w-20 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-dia`}
          className="text-xs text-muted-foreground"
        >
          Dia
        </label>
        <Input
          id={`${prefixo}-dia`}
          name="dia"
          type="number"
          min={1}
          max={31}
          defaultValue={d?.dia}
          required
          className="h-9"
        />
      </div>
      <div className="flex w-36 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-mes`}
          className="text-xs text-muted-foreground"
        >
          Mês
        </label>
        <select
          id={`${prefixo}-mes`}
          name="mes"
          defaultValue={d?.mes ?? ""}
          required
          className={seletor}
        >
          <option value="" disabled>
            Escolha
          </option>
          {NOMES_MES.map((m, i) => (
            <option key={m} value={i + 1} className="capitalize">
              {m}
            </option>
          ))}
        </select>
      </div>
      <div className="flex w-40 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-ano`}
          className="text-xs text-muted-foreground"
        >
          Repete
        </label>
        <select
          id={`${prefixo}-ano`}
          name="ano"
          defaultValue={d?.ano ?? ""}
          className={seletor}
        >
          <option value="">Todo ano</option>
          {[anoAtual, anoAtual + 1].map((a) => (
            <option key={a} value={a}>
              Só em {a}
            </option>
          ))}
        </select>
      </div>
      <div className="flex w-44 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-ant`}
          className="text-xs text-muted-foreground"
        >
          Lembrar a equipe
        </label>
        <select
          id={`${prefixo}-ant`}
          name="antecedencia_dias"
          defaultValue={d?.antecedencia_dias ?? 21}
          className={seletor}
        >
          {ANTECEDENCIAS.map((n) => (
            <option key={n} value={n}>
              {n === 0 ? "No dia" : `${n} dias antes`}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-48 flex-[2] flex-col gap-1">
        <label
          htmlFor={`${prefixo}-obs`}
          className="text-xs text-muted-foreground"
        >
          Observação (opcional)
        </label>
        <Input
          id={`${prefixo}-obs`}
          name="observacao"
          defaultValue={d?.observacao ?? ""}
          maxLength={500}
          placeholder="Ex.: campanha de sementes, posts nos stories"
          className="h-9"
        />
      </div>
    </>
  );
}

export default async function DatasPage({
  params,
}: PageProps<"/clientes/[id]/datas">) {
  const { id } = await params;
  const { cliente, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("datas_comemorativas")
    .select("id, titulo, dia, mes, ano, antecedencia_dias, observacao")
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null);
  const hoje = hojeIso();
  const anoAtual = Number(hoje.slice(0, 4));
  // da mais próxima para a mais distante; as de um ano que já passou vão para o fim
  const datas = ((data ?? []) as Data[])
    .map((d) => ({ d, proxima: proximaOcorrencia(d, hoje) }))
    .sort((a, b) => (a.proxima ?? "9999").localeCompare(b.proxima ?? "9999"));

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Datas importantes deste cliente (aniversário da empresa, datas do
        segmento, campanhas). A equipe do cliente recebe um lembrete antes de
        cada uma, para dar tempo de criar a campanha e as postagens. Elas também
        aparecem no calendário da produção.
      </p>
      <section
        aria-label="Datas comemorativas"
        className="overflow-hidden rounded-xl border bg-card"
      >
        {datas.length === 0 && (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            Nenhuma data cadastrada para este cliente ainda.
          </p>
        )}
        <ul>
          {datas.map(({ d, proxima }) => (
            <li
              key={d.id}
              className="flex flex-wrap items-end gap-2 border-b px-5 py-3 last:border-0"
            >
              {podeEditar ? (
                <>
                  <FormAcao
                    acao={salvarDataComemorativa}
                    className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={d.id} />
                    <Campos d={d} prefixo={d.id} anoAtual={anoAtual} />
                    <BotaoEnviar variante="outline" className="h-9">
                      Salvar
                    </BotaoEnviar>
                  </FormAcao>
                  <FormAcao acao={removerDataComemorativa}>
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={d.id} />
                    <button
                      type="submit"
                      aria-label={`Remover ${d.titulo}`}
                      className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </FormAcao>
                </>
              ) : (
                <div className="flex flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium">{d.titulo}</span>
                  <span className="text-muted-foreground">
                    {String(d.dia).padStart(2, "0")}/
                    {String(d.mes).padStart(2, "0")}
                    {d.ano ? `/${d.ano}` : ", todo ano"}
                  </span>
                </div>
              )}
              <p className="basis-full text-xs text-muted-foreground">
                {proxima
                  ? `Próxima: ${dataBr(proxima)}. Lembrete a partir de ${dataBr(inicioDoLembrete(proxima, d.antecedencia_dias))}.`
                  : "Essa data era só de um ano que já passou."}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {podeEditar && (
        <section
          aria-label="Adicionar data"
          className="rounded-xl border bg-card p-5"
        >
          <h2 className="mb-3 text-base font-semibold">Adicionar data</h2>
          <FormAcao
            acao={salvarDataComemorativa}
            limparAoSalvar
            mostrarOk
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <Campos prefixo="nova" anoAtual={anoAtual} />
            <BotaoEnviar className="h-9">Adicionar</BotaoEnviar>
          </FormAcao>
        </section>
      )}
    </>
  );
}
