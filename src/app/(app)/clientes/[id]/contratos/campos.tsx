import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import {
  MODELOS_COBRANCA,
  PERIODICIDADES,
  REGRAS_EXCEDENTE,
  STATUS_CONTRATO,
} from "@/lib/contratos";

export type Contrato = {
  id: string;
  titulo: string;
  status: keyof typeof STATUS_CONTRATO;
  tipo: "recorrente" | "projeto";
  vigencia_inicio: string;
  vigencia_fim: string | null;
  modelo_cobranca: keyof typeof MODELOS_COBRANCA;
  valor_mensal: number | string | null;
  valor_por_km: number | string | null;
  emergencia_cobrada: boolean;
  valor_emergencia: number | string | null;
  sla: string | null;
  reajuste: string | null;
  franquia_acumulativa: boolean;
};

export type ItemContrato = {
  id: string;
  contrato_id: string;
  formato_id: string | null;
  servico_id: string | null;
  marca_id: string | null;
  quantidade: number;
  periodicidade: keyof typeof PERIODICIDADES;
  alerta_percentual: number;
  regra_excedente: keyof typeof REGRAS_EXCEDENTE;
  valor_unitario: number | string | null;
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

const num = (v: number | string | null | undefined) =>
  v === null || v === undefined ? "" : String(v).replace(".", ",");

export function CamposContrato({
  c,
  prefixo,
}: {
  c?: Contrato;
  prefixo: string;
}) {
  const f = (n: string) => `${prefixo}-${n}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Campo id={f("titulo")} rotulo="Título" className="sm:col-span-2">
        <Input
          id={f("titulo")}
          name="titulo"
          defaultValue={c?.titulo}
          required
          maxLength={120}
          placeholder="Social media 2027"
        />
      </Campo>
      <Campo id={f("tipo")} rotulo="Tipo">
        <select
          id={f("tipo")}
          name="tipo"
          defaultValue={c?.tipo ?? "recorrente"}
          className={seletor}
        >
          <option value="recorrente">Recorrente (franquia mensal)</option>
          <option value="projeto">Projeto (entregáveis com prazo)</option>
        </select>
      </Campo>
      <Campo id={f("status")} rotulo="Situação">
        <select
          id={f("status")}
          name="status"
          defaultValue={c?.status ?? "rascunho"}
          className={seletor}
        >
          {Object.entries(STATUS_CONTRATO).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("cobranca")} rotulo="Cobrança">
        <select
          id={f("cobranca")}
          name="modelo_cobranca"
          defaultValue={c?.modelo_cobranca ?? "mensal"}
          className={seletor}
        >
          {Object.entries(MODELOS_COBRANCA).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("inicio")} rotulo="Início da vigência">
        <Input
          id={f("inicio")}
          name="vigencia_inicio"
          type="date"
          defaultValue={c?.vigencia_inicio}
          required
        />
      </Campo>
      <Campo id={f("fim")} rotulo="Fim da vigência">
        <Input
          id={f("fim")}
          name="vigencia_fim"
          type="date"
          defaultValue={c?.vigencia_fim ?? ""}
        />
      </Campo>
      <Campo id={f("mensal")} rotulo="Valor mensal (R$)">
        <Input
          id={f("mensal")}
          name="valor_mensal"
          inputMode="decimal"
          defaultValue={num(c?.valor_mensal)}
          placeholder="3500,00"
        />
      </Campo>
      <Campo id={f("km")} rotulo="Valor por km rodado (R$)">
        <Input
          id={f("km")}
          name="valor_por_km"
          inputMode="decimal"
          defaultValue={num(c?.valor_por_km)}
          placeholder="1,80"
        />
      </Campo>
      <Campo id={f("emergencia")} rotulo="Valor da emergência (R$)">
        <Input
          id={f("emergencia")}
          name="valor_emergencia"
          inputMode="decimal"
          defaultValue={num(c?.valor_emergencia)}
          placeholder="500,00"
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="emergencia_cobrada"
          defaultChecked={c?.emergencia_cobrada}
          className="size-4 accent-[var(--primary)]"
        />
        Emergência cobrada (o cliente é avisado do valor antes de acionar)
      </label>
      <Campo id={f("sla")} rotulo="SLA" className="sm:col-span-2">
        <Input
          id={f("sla")}
          name="sla"
          defaultValue={c?.sla ?? ""}
          maxLength={500}
          placeholder="Retorno em até 1 dia útil"
        />
      </Campo>
      <Campo id={f("reajuste")} rotulo="Reajuste" className="sm:col-span-2">
        <Input
          id={f("reajuste")}
          name="reajuste"
          defaultValue={c?.reajuste ?? ""}
          maxLength={500}
          placeholder="IPCA a cada 12 meses"
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
        <input
          type="checkbox"
          name="franquia_acumulativa"
          defaultChecked={c?.franquia_acumulativa}
          className="size-4 accent-[var(--primary)]"
        />
        Franquia acumulativa (o que sobra de um mês passa para o seguinte)
      </label>
    </div>
  );
}

export function CamposItem({
  i,
  prefixo,
}: {
  i?: ItemContrato;
  prefixo: string;
}) {
  const f = (n: string) => `${prefixo}-${n}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Campo id={f("qtd")} rotulo="Quantidade">
        <Input
          id={f("qtd")}
          name="quantidade"
          type="number"
          min={1}
          max={10000}
          defaultValue={i?.quantidade ?? 4}
          required
        />
      </Campo>
      <Campo id={f("per")} rotulo="Periodicidade">
        <select
          id={f("per")}
          name="periodicidade"
          defaultValue={i?.periodicidade ?? "mensal"}
          className={seletor}
        >
          {Object.entries(PERIODICIDADES).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("alerta")} rotulo="Avisar em (%)">
        <Input
          id={f("alerta")}
          name="alerta_percentual"
          type="number"
          min={1}
          max={100}
          defaultValue={i?.alerta_percentual ?? 80}
          required
        />
      </Campo>
      <Campo id={f("regra")} rotulo="Se passar do limite">
        <select
          id={f("regra")}
          name="regra_excedente"
          defaultValue={i?.regra_excedente ?? "pedir_autorizacao"}
          className={seletor}
        >
          {Object.entries(REGRAS_EXCEDENTE).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
      </Campo>
      <Campo id={f("valor")} rotulo="Valor unitário (R$)">
        <Input
          id={f("valor")}
          name="valor_unitario"
          inputMode="decimal"
          defaultValue={num(i?.valor_unitario)}
          placeholder="250,00"
        />
      </Campo>
    </div>
  );
}
