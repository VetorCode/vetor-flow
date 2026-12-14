"use client";

import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import {
  concluirPendencia,
  decidirPendencia,
  removerPendencia,
  salvarAta,
  sugerirPendencia,
} from "./actions";

const campo = "flex flex-col gap-1 text-sm font-medium";
const area =
  "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";

export function FormAta({
  id,
  ata,
  decisoes,
  pode,
}: {
  id: string;
  ata: string;
  decisoes: string;
  pode: boolean;
}) {
  return (
    <FormAcao acao={salvarAta} mostrarOk className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <label className={campo}>
        Decisões
        <textarea
          name="decisoes"
          className={area}
          defaultValue={decisoes}
          maxLength={8000}
          disabled={!pode}
          placeholder="Uma decisão por linha"
        />
      </label>
      <label className={campo}>
        Anotações da reunião (pode colar a transcrição)
        <textarea
          name="ata"
          className={`${area} min-h-48`}
          defaultValue={ata}
          maxLength={20000}
          disabled={!pode}
        />
      </label>
      {pode && (
        <div>
          <BotaoEnviar>Salvar ata</BotaoEnviar>
        </div>
      )}
    </FormAcao>
  );
}

export function FormPendencia({
  id,
  membros,
}: {
  id: string;
  membros: { id: string; nome: string }[];
}) {
  return (
    <FormAcao
      acao={sugerirPendencia}
      mostrarOk
      limparAoSalvar
      className="grid gap-3 md:grid-cols-4"
    >
      <input type="hidden" name="id" value={id} />
      <label className={`${campo} md:col-span-2`}>
        O que precisa ser feito
        <Input name="descricao" maxLength={500} required />
      </label>
      <label className={campo}>
        Responsável
        <select name="responsavel" className={seletor} required defaultValue="">
          <option value="">Escolha…</option>
          {membros.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
      </label>
      <label className={campo}>
        Prazo
        <Input name="prazo" type="date" />
      </label>
      <div className="md:col-span-4">
        <BotaoEnviar>Sugerir ao responsável</BotaoEnviar>
      </div>
    </FormAcao>
  );
}

export function AcoesPendencia({
  id,
  situacao,
  souResponsavel,
  podeRemover,
}: {
  id: string;
  situacao: string;
  souResponsavel: boolean;
  podeRemover: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {situacao === "sugerida" && souResponsavel && (
        <>
          <FormAcao acao={decidirPendencia} className="flex">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="decisao" value="aceita" />
            <BotaoEnviar>Aceitar</BotaoEnviar>
          </FormAcao>
          <FormAcao acao={decidirPendencia} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="decisao" value="recusada" />
            <Input
              name="motivo"
              placeholder="Motivo da recusa"
              className="h-8 w-48"
            />
            <BotaoEnviar variante="outline">Recusar</BotaoEnviar>
          </FormAcao>
        </>
      )}
      {situacao === "aceita" && souResponsavel && (
        <FormAcao acao={concluirPendencia} className="flex">
          <input type="hidden" name="id" value={id} />
          <BotaoEnviar variante="outline">Concluir</BotaoEnviar>
        </FormAcao>
      )}
      {situacao === "sugerida" && podeRemover && (
        <FormAcao acao={removerPendencia} className="flex">
          <input type="hidden" name="id" value={id} />
          <BotaoEnviar variante="ghost">Remover</BotaoEnviar>
        </FormAcao>
      )}
    </div>
  );
}
