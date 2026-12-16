"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoAcao } from "@/lib/erros-banco";
import { solicitarPedido } from "../../actions";

const areaDeTexto =
  "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function FormularioPedidoCliente({
  clientes,
}: {
  clientes: { id: string; nome: string }[];
}) {
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    solicitarPedido,
    {},
  );

  if (estado.ok) {
    return (
      <div className="flex max-w-xl flex-col gap-4 rounded-xl border bg-card p-6">
        <Mensagem tipo="aviso">{estado.ok}</Mensagem>
        <Button asChild className="w-fit">
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      action={acao}
      className="flex max-w-xl flex-col gap-4 rounded-xl border bg-card p-6"
      noValidate
    >
      {clientes.length > 1 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="cliente_id">Para qual empresa?</Label>
          <select
            id="cliente_id"
            name="cliente_id"
            required
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="cliente_id" value={clientes[0].id} />
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="titulo">Título do pedido</Label>
        <Input
          id="titulo"
          name="titulo"
          required
          maxLength={120}
          placeholder="Ex.: Post para o Dia do Campo"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="briefing">O que você precisa?</Label>
        <textarea
          id="briefing"
          name="briefing"
          required
          maxLength={4000}
          className={areaDeTexto}
          placeholder="Descreva o que quer, para onde vai (Instagram, folder, etc.) e qualquer detalhe importante."
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="objetivo">Objetivo (opcional)</Label>
        <Input
          id="objetivo"
          name="objetivo"
          maxLength={1000}
          placeholder="Ex.: aumentar as visitas ao estande"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="prazo">Prazo sugerido (opcional)</Label>
        <Input id="prazo" name="prazo" type="date" className="w-48" />
        <p className="text-xs text-muted-foreground">
          É uma sugestão. A agência confirma ou propõe outra data, explicando o
          motivo.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="links">Links de referência (opcional)</Label>
        <textarea
          id="links"
          name="links"
          maxLength={4000}
          className={`${areaDeTexto} min-h-20`}
          placeholder="Um link por linha: posts, vídeos, pastas com fotos…"
        />
      </div>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Button type="submit" disabled={enviando} className="w-fit">
        {enviando ? "Enviando…" : "Enviar pedido"}
      </Button>
    </form>
  );
}
