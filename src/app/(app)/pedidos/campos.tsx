import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { COMPLEXIDADE, PRIORIDADE } from "@/lib/pedidos";

export type PedidoForm = {
  titulo: string;
  briefing: string | null;
  objetivo: string | null;
  prioridade: keyof typeof PRIORIDADE;
  complexidade: keyof typeof COMPLEXIDADE | null;
  mes_referencia: string | null;
  prazo_prometido: string | null;
};

function Campo({
  id,
  rotulo,
  className,
  children,
}: {
  id: string;
  rotulo: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {rotulo}
      </label>
      {children}
    </div>
  );
}

const areaTexto =
  "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function CamposPedido({
  p,
  prefixo,
}: {
  p?: PedidoForm;
  prefixo: string;
}) {
  const f = (n: string) => `${prefixo}-${n}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Campo
        id={f("titulo")}
        rotulo="Título do pedido"
        className="sm:col-span-2 lg:col-span-4"
      >
        <Input
          id={f("titulo")}
          name="titulo"
          defaultValue={p?.titulo}
          required
          maxLength={120}
          placeholder="Campanha de Natal"
        />
      </Campo>
      <Campo
        id={f("briefing")}
        rotulo="Briefing"
        className="sm:col-span-2 lg:col-span-4"
      >
        <textarea
          id={f("briefing")}
          name="briefing"
          defaultValue={p?.briefing ?? ""}
          maxLength={10000}
          className={areaTexto}
          placeholder="O que o cliente pediu, referências, o que não pode faltar…"
        />
      </Campo>
      <Campo
        id={f("objetivo")}
        rotulo="Objetivo"
        className="sm:col-span-2 lg:col-span-4"
      >
        <Input
          id={f("objetivo")}
          name="objetivo"
          defaultValue={p?.objetivo ?? ""}
          maxLength={2000}
          placeholder="Gerar pedidos de orçamento até o fim do mês"
        />
      </Campo>
      <Campo id={f("prioridade")} rotulo="Prioridade">
        <select
          id={f("prioridade")}
          name="prioridade"
          defaultValue={p?.prioridade ?? "normal"}
          className={seletor}
        >
          {Object.entries(PRIORIDADE).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("complexidade")} rotulo="Complexidade">
        <select
          id={f("complexidade")}
          name="complexidade"
          defaultValue={p?.complexidade ?? ""}
          className={seletor}
        >
          <option value="">Não definida</option>
          {Object.entries(COMPLEXIDADE).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("mes")} rotulo="Mês de referência">
        <Input
          id={f("mes")}
          name="mes_referencia"
          type="month"
          defaultValue={p?.mes_referencia ?? ""}
        />
      </Campo>
      <Campo id={f("prazo")} rotulo="Prazo prometido ao cliente">
        <Input
          id={f("prazo")}
          name="prazo_prometido"
          type="date"
          defaultValue={p?.prazo_prometido ?? ""}
        />
      </Campo>
    </div>
  );
}
