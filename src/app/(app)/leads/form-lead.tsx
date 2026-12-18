import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { CampoOrigem } from "./campo-origem";
import { salvarLead } from "./actions";
import type { LeadLinha, Responsavel } from "./dados";

const campo = "flex flex-col gap-1 text-sm font-medium";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";
const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function FormLead({
  lead,
  responsaveis,
}: {
  lead?: LeadLinha;
  responsaveis: Responsavel[];
}) {
  return (
    <FormAcao
      acao={salvarLead}
      mostrarOk
      limparAoSalvar={!lead}
      className="grid gap-3 md:grid-cols-2"
    >
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <label className={campo}>
        Empresa
        <Input
          name="empresa"
          defaultValue={lead?.empresa}
          maxLength={120}
          required
        />
      </label>
      <CampoOrigem lead={lead} />
      <label className={campo}>
        Contato
        <Input
          name="contato_nome"
          defaultValue={lead?.contato_nome ?? ""}
          maxLength={120}
        />
      </label>
      <label className={campo}>
        Telefone
        <Input
          name="contato_telefone"
          defaultValue={lead?.contato_telefone ?? ""}
          maxLength={30}
        />
      </label>
      <label className={campo}>
        E-mail
        <Input
          name="contato_email"
          type="email"
          defaultValue={lead?.contato_email ?? ""}
          maxLength={160}
        />
      </label>
      <label className={campo}>
        Responsável
        <select
          name="responsavel"
          className={seletor}
          defaultValue={lead?.responsavel_id ?? ""}
        >
          <option value="">Eu</option>
          {responsaveis.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={campo}>
        Valor estimado (R$)
        <span className="text-xs font-normal text-muted-foreground">
          Vale até ligar uma proposta: depois disso, o valor do lead é a soma
          das propostas ligadas.
        </span>
        <Input
          name="valor"
          inputMode="decimal"
          defaultValue={
            lead?.valor_estimado == null
              ? ""
              : String(lead.valor_estimado).replace(".", ",")
          }
          placeholder="25.000,00"
        />
      </label>
      <div className="grid grid-cols-[1fr_9.5rem] gap-2">
        <label className={campo}>
          Próxima ação
          <Input
            name="proxima_acao"
            defaultValue={lead?.proxima_acao ?? ""}
            maxLength={200}
          />
        </label>
        <label className={campo}>
          Quando
          <Input
            name="proxima_acao_em"
            type="date"
            defaultValue={lead?.proxima_acao_em ?? ""}
          />
        </label>
      </div>
      <label className={`${campo} md:col-span-2`}>
        Observações
        <textarea
          name="observacoes"
          className={area}
          defaultValue={lead?.observacoes ?? ""}
          maxLength={2000}
        />
      </label>
      <div className="md:col-span-2">
        <BotaoEnviar>{lead ? "Salvar lead" : "Cadastrar lead"}</BotaoEnviar>
      </div>
    </FormAcao>
  );
}
