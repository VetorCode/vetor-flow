import { Check, RotateCcw, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { dataBr, diasParaFim } from "@/lib/contratos";
import { cn } from "@/lib/utils";
import {
  adicionarEntregavel,
  clienteAtrasou,
  marcarEntregavel,
  removerEntregavel,
} from "../../../contratos/actions";

export type Entregavel = {
  id: string;
  contrato_id: string;
  titulo: string;
  descricao: string | null;
  prazo: string | null;
  estado: "pendente" | "entregue";
  entregue_em: string | null;
};
export type Atraso = {
  id: string;
  contrato_id: string;
  dias: number;
  motivo: string;
  criado_em: string;
};

function Situacao({ e }: { e: Entregavel }) {
  if (e.estado === "entregue")
    return (
      <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
        Entregue
        {e.entregue_em ? ` em ${dataBr(e.entregue_em.slice(0, 10))}` : ""}
      </span>
    );
  const dias = diasParaFim(e.prazo);
  if (dias === null)
    return <span className="text-xs text-muted-foreground">Sem prazo</span>;
  if (dias < 0)
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
        Atrasado há {Math.abs(dias)} {Math.abs(dias) === 1 ? "dia" : "dias"}
      </span>
    );
  if (dias <= 7)
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
        {dias === 0
          ? "Vence hoje"
          : `Vence em ${dias} ${dias === 1 ? "dia" : "dias"}`}
      </span>
    );
  return (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      Pendente
    </span>
  );
}

/** Contrato de projeto: entregáveis com prazo, aviso de atraso e o botão "Cliente atrasou". */
export function Entregaveis({
  clienteId,
  contratoId,
  entregaveis,
  atrasos,
  podeEditar,
}: {
  clienteId: string;
  contratoId: string;
  entregaveis: Entregavel[];
  atrasos: Atraso[];
  podeEditar: boolean;
}) {
  const feitos = entregaveis.filter((e) => e.estado === "entregue").length;
  return (
    <div className="border-b px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-medium">Entregáveis do projeto</h3>
        {entregaveis.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {feitos} de {entregaveis.length} entregues
          </span>
        )}
      </div>

      {entregaveis.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Nenhum entregável ainda. Cadastre cada entrega com o prazo combinado.
        </p>
      ) : (
        <ul className="mt-2 divide-y rounded-lg border">
          {entregaveis.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-sm font-medium",
                    e.estado === "entregue" &&
                      "text-muted-foreground line-through",
                  )}
                >
                  {e.titulo}
                </p>
                {e.descricao && (
                  <p className="text-xs text-muted-foreground">{e.descricao}</p>
                )}
              </div>
              <span className="text-sm tabular-nums text-muted-foreground">
                {e.prazo ? dataBr(e.prazo) : ""}
              </span>
              <Situacao e={e} />
              {podeEditar && (
                <div className="flex items-center gap-1">
                  <FormAcao acao={marcarEntregavel} className="flex">
                    <input type="hidden" name="cliente_id" value={clienteId} />
                    <input type="hidden" name="id" value={e.id} />
                    <input
                      type="hidden"
                      name="entregue"
                      value={e.estado === "entregue" ? "nao" : "sim"}
                    />
                    <button
                      type="submit"
                      title={
                        e.estado === "entregue"
                          ? "Voltar para pendente"
                          : "Marcar como entregue"
                      }
                      aria-label={
                        e.estado === "entregue"
                          ? `Voltar ${e.titulo} para pendente`
                          : `Marcar ${e.titulo} como entregue`
                      }
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      {e.estado === "entregue" ? (
                        <RotateCcw className="size-4" aria-hidden="true" />
                      ) : (
                        <Check className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </FormAcao>
                  <FormAcao acao={removerEntregavel} className="flex">
                    <input type="hidden" name="cliente_id" value={clienteId} />
                    <input type="hidden" name="id" value={e.id} />
                    <button
                      type="submit"
                      title="Remover"
                      aria-label={`Remover ${e.titulo}`}
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </FormAcao>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {atrasos.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-medium">Atrasos do cliente neste projeto</p>
          <ul className="mt-1 space-y-0.5">
            {atrasos.map((a) => (
              <li key={a.id}>
                {dataBr(a.criado_em.slice(0, 10))}: {a.dias}{" "}
                {a.dias === 1 ? "dia" : "dias"} · {a.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}

      {podeEditar && (
        <div className="mt-3 flex flex-col gap-3">
          <details>
            <summary className="w-fit cursor-pointer text-sm font-medium text-primary">
              Adicionar entregável
            </summary>
            <FormAcao
              acao={adicionarEntregavel}
              limparAoSalvar
              mostrarOk
              className="mt-3 flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="cliente_id" value={clienteId} />
              <input type="hidden" name="contrato_id" value={contratoId} />
              <div className="flex min-w-56 flex-1 flex-col gap-1.5">
                <label
                  htmlFor={`ent-t-${contratoId}`}
                  className="text-sm font-medium"
                >
                  Entregável
                </label>
                <Input
                  id={`ent-t-${contratoId}`}
                  name="titulo"
                  required
                  maxLength={160}
                  placeholder="Diagnóstico e pesquisa"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={`ent-p-${contratoId}`}
                  className="text-sm font-medium"
                >
                  Prazo
                </label>
                <Input id={`ent-p-${contratoId}`} name="prazo" type="date" />
              </div>
              <div className="flex w-40 flex-col gap-1.5">
                <label
                  htmlFor={`ent-d-${contratoId}`}
                  className="text-sm font-medium"
                >
                  Ou dias após o início
                </label>
                <Input
                  id={`ent-d-${contratoId}`}
                  name="dias_apos_inicio"
                  type="number"
                  min={0}
                  max={3650}
                  placeholder="30"
                />
              </div>
              <BotaoEnviar>Adicionar</BotaoEnviar>
            </FormAcao>
            <p className="mt-1 text-xs text-muted-foreground">
              Sem prazo, o sistema sugere a data: início do contrato mais os
              dias informados.
            </p>
          </details>
          <details>
            <summary className="w-fit cursor-pointer text-sm font-medium text-primary">
              Cliente atrasou
            </summary>
            <FormAcao
              acao={clienteAtrasou}
              limparAoSalvar
              mostrarOk
              className="mt-3 flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="cliente_id" value={clienteId} />
              <input type="hidden" name="contrato_id" value={contratoId} />
              <div className="flex w-32 flex-col gap-1.5">
                <label
                  htmlFor={`atr-d-${contratoId}`}
                  className="text-sm font-medium"
                >
                  Dias de atraso
                </label>
                <Input
                  id={`atr-d-${contratoId}`}
                  name="dias"
                  type="number"
                  min={1}
                  max={365}
                  required
                />
              </div>
              <div className="flex min-w-64 flex-1 flex-col gap-1.5">
                <label
                  htmlFor={`atr-m-${contratoId}`}
                  className="text-sm font-medium"
                >
                  Motivo
                </label>
                <Input
                  id={`atr-m-${contratoId}`}
                  name="motivo"
                  required
                  maxLength={500}
                  placeholder="Material da Enredo não enviado"
                />
              </div>
              <BotaoEnviar>Empurrar prazos</BotaoEnviar>
            </FormAcao>
            <p className="mt-1 text-xs text-muted-foreground">
              Os prazos pendentes e o fim do contrato andam o mesmo número de
              dias, e o atraso fica registrado aqui.
            </p>
          </details>
        </div>
      )}
    </div>
  );
}
