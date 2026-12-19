import { Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { CORES_TEMA } from "@/lib/planejamento";
import { arquivarMarcaDoCliente, criarMarcaDoCliente } from "../../actions";

export type MarcaDoCliente = { id: string; nome: string; cor: string | null };

/** Marcas do cliente: cada item do contrato pode ter o seu limite por marca. */
export function MarcasDoCliente({
  clienteId,
  marcas,
  podeEditar,
}: {
  clienteId: string;
  marcas: MarcaDoCliente[];
  podeEditar: boolean;
}) {
  if (!marcas.length && !podeEditar) return null;
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">Marcas do cliente</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Use quando o cliente tem mais de uma marca. Cada item da franquia pode
        ter o limite de uma marca, e toda peça passa a dizer a qual marca
        pertence.
      </p>
      {marcas.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {marcas.map((m) => (
            <li
              key={m.id}
              className="flex items-center gap-2 rounded-full border py-1 pr-1.5 pl-3 text-sm"
            >
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: m.cor ?? "#94a3b8" }}
                aria-hidden="true"
              />
              {m.nome}
              {podeEditar && (
                <FormAcao acao={arquivarMarcaDoCliente} className="flex">
                  <input type="hidden" name="cliente_id" value={clienteId} />
                  <input type="hidden" name="id" value={m.id} />
                  <button
                    type="submit"
                    aria-label={`Arquivar a marca ${m.nome}`}
                    title="Arquivar a marca"
                    className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </FormAcao>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeEditar && (
        <FormAcao
          acao={criarMarcaDoCliente}
          limparAoSalvar
          mostrarOk
          className="mt-3 flex flex-wrap items-end gap-3"
        >
          <input type="hidden" name="cliente_id" value={clienteId} />
          <div className="flex min-w-56 flex-col gap-1.5">
            <label htmlFor="marca-nome" className="text-sm font-medium">
              Nova marca
            </label>
            <Input
              id="marca-nome"
              name="nome"
              maxLength={80}
              required
              placeholder="Nome da marca"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="marca-cor" className="text-sm font-medium">
              Cor
            </label>
            <select id="marca-cor" name="cor" className={seletor}>
              {CORES_TEMA.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <BotaoEnviar>Adicionar marca</BotaoEnviar>
        </FormAcao>
      )}
    </section>
  );
}
