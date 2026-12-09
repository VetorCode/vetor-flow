import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { decidirVersao } from "./actions";

/**
 * Aprovar ou pedir ajuste. Para a gestão, abre fechado ("Decidir pelo cliente"); no portal
 * (comoCliente) o formulário já aparece aberto, com os textos na voz do cliente.
 */
export function DecidirVersao({
  pedidoId,
  versaoId,
  rotulo,
  comoCliente = false,
}: {
  pedidoId: string;
  versaoId: string;
  rotulo: string;
  comoCliente?: boolean;
}) {
  const formulario = (
    <FormAcao
      acao={decidirVersao}
      limparAoSalvar
      className="mt-2 flex flex-col gap-2"
    >
      <input type="hidden" name="pedido_id" value={pedidoId} />
      <input type="hidden" name="id" value={versaoId} />
      <label htmlFor={`dec-${versaoId}`} className="text-xs font-medium">
        {comoCliente
          ? "Seu comentário (obrigatório para pedir ajuste)"
          : "Comentário do cliente (obrigatório para pedir ajuste)"}
      </label>
      <textarea
        id={`dec-${versaoId}`}
        name="comentario"
        rows={comoCliente ? 3 : 2}
        maxLength={1000}
        aria-label={`Comentário sobre ${rotulo}`}
        className="rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
      />
      <div className="flex flex-wrap gap-2">
        <BotaoEnviar name="decisao" value="aprovar" className="h-8">
          Aprovar
        </BotaoEnviar>
        <BotaoEnviar
          name="decisao"
          value="ajuste"
          variante="outline"
          className="h-8"
        >
          Pedir ajuste
        </BotaoEnviar>
      </div>
    </FormAcao>
  );
  if (comoCliente) return formulario;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
        Decidir pelo cliente
      </summary>
      {formulario}
    </details>
  );
}
