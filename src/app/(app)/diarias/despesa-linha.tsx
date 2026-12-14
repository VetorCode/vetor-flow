/* eslint-disable @next/next/no-img-element -- links assinados do Storage; o otimizador do Next não se aplica */
"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dinheiro } from "@/lib/contratos";
import { ROTULO_CATEGORIA_DESPESA } from "@/lib/diarias";
import { linkDoMapa } from "@/lib/exif-gps";
import { removerDespesa } from "./actions";
import {
  FormularioDespesa,
  type DespesaParaEditar,
} from "./formulario-despesa";

const FOTOS = [
  ["comprovante", "Nota"],
  ["painel_antes", "Painel antes"],
  ["painel_depois", "Painel depois"],
  ["foto_adicional", "Foto adicional"],
] as const;

/** Uma despesa da diária: resumo com miniaturas das fotos; quem tria edita ou remove. */
export function DespesaLinha({
  diariaId,
  despesa,
  urls,
  podeEditar,
}: {
  diariaId: string;
  despesa: DespesaParaEditar;
  urls: Record<string, string>;
  podeEditar: boolean;
}) {
  const [editando, setEditando] = useState(false);
  if (editando)
    return (
      <div className="rounded-lg border bg-muted/30 p-3">
        <FormularioDespesa
          diariaId={diariaId}
          despesa={despesa}
          urls={urls}
          aoConcluir={() => setEditando(false)}
        />
      </div>
    );
  const gps =
    despesa.latitude != null && despesa.longitude != null
      ? { latitude: despesa.latitude, longitude: despesa.longitude }
      : null;
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <FormAcao
        acao={removerDespesa}
        className="flex flex-wrap items-center gap-2"
      >
        <input type="hidden" name="id" value={despesa.id} />
        <span className="min-w-0 flex-1">
          {ROTULO_CATEGORIA_DESPESA[despesa.categoria] ?? "Outros"} ·{" "}
          {despesa.descricao}
        </span>
        <span>{dinheiro(despesa.valor)}</span>
        {podeEditar && (
          <>
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Editar
            </button>
            <BotaoEnviar variante="ghost">Remover</BotaoEnviar>
          </>
        )}
      </FormAcao>
      {(FOTOS.some(([c]) => despesa[c]) || gps) && (
        <div className="flex flex-wrap items-center gap-2">
          {FOTOS.map(([campo, rotulo]) => {
            const caminho = despesa[campo];
            const url = caminho ? urls[caminho] : null;
            return url ? (
              <a
                key={campo}
                href={url}
                target="_blank"
                rel="noreferrer"
                title={rotulo}
              >
                <img
                  src={url}
                  alt={rotulo}
                  className="h-10 w-14 rounded border object-cover"
                />
              </a>
            ) : null;
          })}
          {gps && (
            <a
              href={linkDoMapa(gps)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-xs text-green-700 underline"
            >
              <MapPin className="size-3.5" /> Ver local no mapa
            </a>
          )}
        </div>
      )}
    </div>
  );
}
