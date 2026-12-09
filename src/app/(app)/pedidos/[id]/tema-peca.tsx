import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { seletor } from "@/lib/estilos";
import { cn } from "@/lib/utils";
import { definirTemaPeca } from "../actions";

export type TemaOpcao = {
  id: string;
  nome: string;
  frente: string;
  cor: string | null;
};

/** Liga a peça a um tema (linha editorial) do planejamento do cliente. */
export function TemaDaPeca({
  pedidoId,
  pecaId,
  temaId,
  temas,
  podeEditar,
}: {
  pedidoId: string;
  pecaId: string;
  temaId: string | null;
  temas: TemaOpcao[];
  podeEditar: boolean;
}) {
  const atual = temas.find((t) => t.id === temaId);
  if (!podeEditar)
    return atual ? (
      <p className="flex items-center gap-2 text-sm">
        <span
          className="size-2.5 rounded-full"
          style={{ backgroundColor: atual.cor ?? "#94a3b8" }}
          aria-hidden="true"
        />
        Tema: {atual.frente} · {atual.nome}
      </p>
    ) : null;
  if (!temas.length && !temaId) return null;
  return (
    <FormAcao
      acao={definirTemaPeca}
      mostrarOk
      className="flex flex-wrap items-end gap-2"
    >
      <input type="hidden" name="pedido_id" value={pedidoId} />
      <input type="hidden" name="peca_id" value={pecaId} />
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <label
          htmlFor={`tema-${pecaId}`}
          className="text-xs text-muted-foreground"
        >
          Tema (linha editorial)
        </label>
        <select
          id={`tema-${pecaId}`}
          name="tema_id"
          defaultValue={temaId ?? ""}
          className={cn(seletor, "h-9")}
        >
          <option value="">Sem tema</option>
          {temas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.frente} · {t.nome}
            </option>
          ))}
        </select>
      </div>
      <BotaoEnviar variante="outline">Salvar tema</BotaoEnviar>
    </FormAcao>
  );
}
