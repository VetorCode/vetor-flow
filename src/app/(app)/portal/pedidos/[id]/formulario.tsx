"use client";

import { FormAcao, BotaoEnviar } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editarPedidoDoCliente } from "../../actions";

const areaDeTexto =
  "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function FormularioEditarPedido({
  pedido,
  prazoEditavel,
}: {
  pedido: {
    id: string;
    titulo: string;
    briefing: string;
    objetivo: string;
    prazo: string;
  };
  prazoEditavel: boolean;
}) {
  return (
    <FormAcao
      acao={editarPedidoDoCliente}
      mostrarOk
      className="flex flex-col gap-4 rounded-xl border bg-card p-6"
    >
      <input type="hidden" name="pedido" value={pedido.id} />
      <p className="text-sm text-muted-foreground">
        Enquanto o atendimento não começa a produção, você pode corrigir o
        pedido. Quem faz a triagem é avisado da mudança.
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="titulo">Título do pedido</Label>
        <Input
          id="titulo"
          name="titulo"
          required
          maxLength={120}
          defaultValue={pedido.titulo}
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
          defaultValue={pedido.briefing}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="objetivo">Objetivo (opcional)</Label>
        <Input
          id="objetivo"
          name="objetivo"
          maxLength={1000}
          defaultValue={pedido.objetivo}
        />
      </div>
      {prazoEditavel ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="prazo">Prazo sugerido (opcional)</Label>
          <Input
            id="prazo"
            name="prazo"
            type="date"
            className="w-48"
            defaultValue={pedido.prazo}
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          O atendimento já respondeu sobre o prazo. Para mudá-lo, fale com a
          agência.
        </p>
      )}
      <BotaoEnviar>Salvar alterações</BotaoEnviar>
    </FormAcao>
  );
}
