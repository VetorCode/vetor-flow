"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { cn } from "@/lib/utils";
import { ROTULOS_TIPO_TAREFA, type TipoTarefa } from "@/lib/formatos";
import { ROTULO_ENTREGA, type Entrega } from "@/lib/entregas";

type Cargo = { id: string; nome: string };

/**
 * Campos de uma tarefa do formato. Na aprovação do cliente não há cargo
 * (vai para os contatos que aprovam) nem pós-publicação.
 */
export function TarefaCampos({
  prefixo,
  cargos,
  inicial,
}: {
  prefixo: string;
  cargos: Cargo[];
  inicial?: {
    titulo: string;
    tipo: TipoTarefa;
    entrega?: Entrega;
    cargo_id: string | null;
    dias: number;
    pos_publicacao: boolean;
  };
}) {
  const [tipo, setTipo] = useState<TipoTarefa>(inicial?.tipo ?? "trabalho");
  const cliente = tipo === "aprovacao_cliente";
  const trabalho = tipo === "trabalho";

  return (
    <>
      <div className="flex min-w-0 flex-1 basis-44 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-titulo`}
          className="text-xs text-muted-foreground"
        >
          Tarefa
        </label>
        <Input
          id={`${prefixo}-titulo`}
          name="titulo"
          defaultValue={inicial?.titulo}
          required
          placeholder="Ex.: Arte"
          className="h-9"
        />
      </div>
      <div className="flex w-48 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-tipo`}
          className="text-xs text-muted-foreground"
        >
          Tipo
        </label>
        <select
          id={`${prefixo}-tipo`}
          name="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoTarefa)}
          className={cn(seletor, "h-9")}
        >
          {Object.entries(ROTULOS_TIPO_TAREFA).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div className="flex w-44 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-entrega`}
          className="text-xs text-muted-foreground"
        >
          O que entrega
        </label>
        {trabalho ? (
          <select
            id={`${prefixo}-entrega`}
            name="entrega"
            defaultValue={inicial?.entrega ?? "nenhuma"}
            className={cn(seletor, "h-9")}
          >
            {Object.entries(ROTULO_ENTREGA).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        ) : (
          <span
            id={`${prefixo}-entrega`}
            className="flex h-9 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground"
          >
            Só trabalho entrega
          </span>
        )}
      </div>
      <div className="flex w-36 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-cargo`}
          className="text-xs text-muted-foreground"
        >
          Quem faz
        </label>
        {cliente ? (
          <span
            id={`${prefixo}-cargo`}
            className="flex h-9 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground"
          >
            Contatos do cliente
          </span>
        ) : (
          <select
            id={`${prefixo}-cargo`}
            name="cargo_id"
            defaultValue={inicial?.cargo_id ?? ""}
            required
            className={cn(seletor, "h-9")}
          >
            <option value="" disabled>
              Escolha
            </option>
            {cargos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex w-16 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-dias`}
          className="text-xs text-muted-foreground"
        >
          Dias úteis
        </label>
        <Input
          id={`${prefixo}-dias`}
          name="dias"
          type="number"
          min={0}
          max={60}
          defaultValue={inicial?.dias ?? 1}
          className="h-9"
        />
      </div>
      <label
        className={`flex h-9 items-center gap-2 self-end text-sm ${cliente ? "opacity-40" : ""}`}
      >
        <input
          type="checkbox"
          name="pos_publicacao"
          defaultChecked={inicial?.pos_publicacao}
          disabled={cliente}
          className="size-4 accent-[var(--primary)]"
        />
        Após publicação
      </label>
    </>
  );
}
