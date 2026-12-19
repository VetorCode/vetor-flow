"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import type { EstadoAcao } from "@/lib/erros-banco";
import type { LinhaTriagem } from "@/lib/pedidos";
import { TipoPecaTag } from "@/components/tipo-peca-tag";
import {
  ordenarTipos,
  TIPOS_PECA,
  tipoPadraoDoFormato,
  tipoPublica,
  type TipoDoFormato,
  type TipoPeca,
} from "@/lib/tipos-peca";
import { triarPedido } from "../actions";

type Servico = {
  id: string;
  nome: string;
  formatos: { id: string; nome: string; tipo_peca: TipoDoFormato }[];
};
type Contrato = { id: string; titulo: string };
type Marca = { id: string; nome: string };
type Linha = {
  chave: number;
  formato_id: string;
  /** Tipo escolhido pelo atendimento; vazio = o padrão do formato. */
  tipo: string;
  marca_id: string;
  quantidade: number;
  titulo: string;
  plataforma: string;
  data_publicacao: string;
};

let proxima = 1;
const nova = (): Linha => ({
  chave: proxima++,
  formato_id: "",
  tipo: "",
  marca_id: "",
  quantidade: 1,
  titulo: "",
  plataforma: "",
  data_publicacao: "",
});

/** Triagem: escolhe o contrato e monta as linhas de peças (formato, quantidade, data). */
export function Triagem({
  pedidoId,
  contratos,
  servicos,
  marcas,
  tiposSolicitados,
  tipoOutro,
  linkContratos,
}: {
  pedidoId: string;
  contratos: Contrato[];
  servicos: Servico[];
  marcas: Marca[];
  /** Tipos que o cliente marcou ao pedir (o atendimento confirma abaixo). */
  tiposSolicitados: TipoPeca[];
  tipoOutro: string | null;
  linkContratos: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    triarPedido,
    {},
  );
  const [linhas, setLinhas] = useState<Linha[]>(() => [nova()]);

  if (!contratos.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Este cliente não tem contrato <strong>Ativo</strong>. Crie ou ative um
        na{" "}
        <a
          href={linkContratos}
          className="font-semibold text-primary underline-offset-2 hover:underline"
        >
          aba Contratos do cliente
        </a>{" "}
        para poder triar o pedido.
      </p>
    );
  }

  const tipoDoFormato = (id: string): TipoDoFormato | undefined =>
    servicos.flatMap((sv) => sv.formatos).find((f) => f.id === id)?.tipo_peca;
  const tipoDaLinha = (l: Linha): TipoPeca =>
    (l.tipo as TipoPeca) || tipoPadraoDoFormato(tipoDoFormato(l.formato_id));
  const mudar = (chave: number, campo: keyof Linha, valor: string | number) =>
    setLinhas((ls) =>
      ls.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)),
    );

  const payload: LinhaTriagem[] = linhas
    .filter((l) => l.formato_id)
    .map((l) => ({
      formato_id: l.formato_id,
      ...(l.tipo && { tipo: l.tipo }),
      ...(l.marca_id && { marca_id: l.marca_id }),
      quantidade: l.quantidade,
      ...(l.titulo.trim() && { titulo: l.titulo.trim() }),
      ...(tipoDaLinha(l) === "social" &&
        l.plataforma.trim() && { plataforma: l.plataforma.trim() }),
      ...(tipoDaLinha(l) === "social" &&
        l.data_publicacao && { data_publicacao: l.data_publicacao }),
    }));
  const total = payload.reduce((s, l) => s + l.quantidade, 0);

  return (
    <form action={acao} className="flex flex-col gap-4">
      <input type="hidden" name="pedido_id" value={pedidoId} />
      <input type="hidden" name="pecas" value={JSON.stringify(payload)} />

      {(tiposSolicitados.length > 0 || tipoOutro) && (
        <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/30 p-3">
          <p className="text-sm font-medium">O cliente pediu</p>
          <div className="flex flex-wrap gap-1.5">
            {ordenarTipos(tiposSolicitados).map((t) => (
              <TipoPecaTag
                key={t}
                tipo={t}
                rotulo={
                  t === "outros" && tipoOutro
                    ? `Outro: ${tipoOutro}`
                    : undefined
                }
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Confirme se é isso mesmo: escolha o <strong>tipo</strong> de cada
            peça abaixo. Só Social Media pede plataforma e data de publicação.
          </p>
        </div>
      )}

      <div className="flex max-w-md flex-col gap-1.5">
        <label htmlFor="triagem-contrato" className="text-sm font-medium">
          Contrato
        </label>
        <select
          id="triagem-contrato"
          name="contrato_id"
          required
          defaultValue={contratos.length === 1 ? contratos[0].id : ""}
          className={seletor}
        >
          {contratos.length > 1 && (
            <option value="" disabled>
              Escolha…
            </option>
          )}
          {contratos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.titulo}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-3">
        {linhas.map((l, i) => (
          <div
            key={l.chave}
            className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3"
          >
            <div className="flex min-w-36 flex-1 flex-col gap-1">
              <label
                htmlFor={`f-${l.chave}`}
                className="text-xs text-muted-foreground"
              >
                Formato
              </label>
              <select
                id={`f-${l.chave}`}
                value={l.formato_id}
                onChange={(e) =>
                  setLinhas((ls) =>
                    ls.map((x) =>
                      x.chave === l.chave
                        ? { ...x, formato_id: e.target.value, tipo: "" }
                        : x,
                    ),
                  )
                }
                className={seletor}
                required={i === 0}
              >
                <option value="">Escolha…</option>
                {servicos.map((s) => (
                  <optgroup key={s.id} label={s.nome}>
                    {s.formatos.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="flex min-w-36 flex-1 flex-col gap-1">
              <label
                htmlFor={`tp-${l.chave}`}
                className="text-xs text-muted-foreground"
              >
                Tipo da peça
              </label>
              <select
                id={`tp-${l.chave}`}
                value={tipoDaLinha(l)}
                onChange={(e) => mudar(l.chave, "tipo", e.target.value)}
                className={seletor}
                disabled={!l.formato_id}
              >
                {TIPOS_PECA.map((t) => (
                  <option key={t.chave} value={t.chave}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
            </div>
            {marcas.length > 0 && (
              <div className="flex min-w-36 flex-1 flex-col gap-1">
                <label
                  htmlFor={`m-${l.chave}`}
                  className="text-xs text-muted-foreground"
                >
                  Marca
                </label>
                <select
                  id={`m-${l.chave}`}
                  value={l.marca_id}
                  onChange={(e) => mudar(l.chave, "marca_id", e.target.value)}
                  className={seletor}
                  required={i === 0}
                >
                  <option value="">Escolha…</option>
                  {marcas.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex w-24 flex-col gap-1">
              <label
                htmlFor={`q-${l.chave}`}
                className="text-xs text-muted-foreground"
              >
                Quantas
              </label>
              <Input
                id={`q-${l.chave}`}
                type="number"
                min={1}
                max={50}
                value={l.quantidade}
                onChange={(e) =>
                  mudar(
                    l.chave,
                    "quantidade",
                    Math.max(1, Number(e.target.value) || 1),
                  )
                }
              />
            </div>
            <div className="flex min-w-36 flex-1 flex-col gap-1">
              <label
                htmlFor={`t-${l.chave}`}
                className="text-xs text-muted-foreground"
              >
                Título (opcional)
              </label>
              <Input
                id={`t-${l.chave}`}
                value={l.titulo}
                maxLength={120}
                onChange={(e) => mudar(l.chave, "titulo", e.target.value)}
                placeholder="Natal"
              />
            </div>
            {tipoPublica(tipoDaLinha(l)) && (
              <>
                <div className="flex min-w-36 flex-1 flex-col gap-1">
                  <label
                    htmlFor={`p-${l.chave}`}
                    className="text-xs text-muted-foreground"
                  >
                    Plataforma
                  </label>
                  <Input
                    id={`p-${l.chave}`}
                    value={l.plataforma}
                    maxLength={60}
                    onChange={(e) =>
                      mudar(l.chave, "plataforma", e.target.value)
                    }
                    placeholder="Instagram"
                  />
                </div>
                <div className="flex min-w-36 flex-1 flex-col gap-1">
                  <label
                    htmlFor={`d-${l.chave}`}
                    className="text-xs text-muted-foreground"
                  >
                    Publicação
                  </label>
                  <Input
                    id={`d-${l.chave}`}
                    type="date"
                    value={l.data_publicacao}
                    onChange={(e) =>
                      mudar(l.chave, "data_publicacao", e.target.value)
                    }
                  />
                </div>
              </>
            )}
            <button
              type="button"
              aria-label={`Remover linha ${i + 1}`}
              disabled={linhas.length === 1}
              onClick={() =>
                setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))
              }
              className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLinhas((ls) => [...ls, nova()])}
          >
            <Plus /> Adicionar formato
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Sem data (peças que não são publicadas não têm), os prazos contam a
        partir de hoje. Cada peça reserva 1 unidade na franquia do contrato.
      </p>

      {estado.erro && (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      {estado.ok && (
        <p role="status" className="text-sm text-accent-foreground">
          {estado.ok}
        </p>
      )}
      <div>
        <Button type="submit" disabled={enviando || total === 0}>
          {enviando
            ? "Criando…"
            : total
              ? `Triar e criar ${total} ${total === 1 ? "peça" : "peças"}`
              : "Escolha um formato"}
        </Button>
      </div>
    </form>
  );
}
