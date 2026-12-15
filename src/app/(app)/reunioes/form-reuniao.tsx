"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import {
  RECORRENCIAS,
  ROTULO_RECORRENCIA,
  ROTULO_TIPO_REUNIAO,
  type Recorrencia,
  type TipoReuniao,
} from "@/lib/reunioes";
import { agendarReuniao } from "./actions";

const campo = "flex flex-col gap-1 text-sm font-medium";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";
const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

type Opcao = { id: string; nome: string };

export function FormReuniao({
  tipos,
  leads,
  clientes,
  membros,
  leadInicial,
  aoConcluir,
}: {
  tipos: TipoReuniao[];
  leads: Opcao[];
  clientes: Opcao[];
  membros: Opcao[];
  leadInicial?: string;
  abrirAoCarregar?: boolean;
  aoConcluir?: () => void;
}) {
  const [tipo, setTipo] = useState<TipoReuniao>(
    leadInicial && tipos.includes("comercial") ? "comercial" : tipos[0],
  );
  const [recor, setRecor] = useState<Recorrencia>("nenhuma");
  return (
    <FormAcao
      acao={agendarReuniao}
      mostrarOk
      limparAoSalvar
      aoConcluir={aoConcluir}
      className="grid gap-3 md:grid-cols-2"
    >
      <label className={campo}>
        Tipo
        <select
          name="tipo"
          className={seletor}
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoReuniao)}
        >
          {tipos.map((t) => (
            <option key={t} value={t}>
              {ROTULO_TIPO_REUNIAO[t]}
            </option>
          ))}
        </select>
      </label>
      <label className={campo}>
        Título
        <Input name="titulo" maxLength={160} required />
      </label>
      {tipo === "comercial" && (
        <label className={campo}>
          Lead
          <select
            name="lead"
            className={seletor}
            defaultValue={leadInicial ?? ""}
          >
            <option value="">Escolha…</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      {tipo === "comercial" && (
        <fieldset className="grid gap-3 rounded-md border p-3 md:col-span-2 md:grid-cols-4">
          <legend className="px-1 text-sm font-medium">
            Novo contato do lead (opcional)
          </legend>
          <Input name="nc_nome" placeholder="Nome" maxLength={120} />
          <Input name="nc_cargo" placeholder="Cargo" maxLength={80} />
          <Input
            name="nc_email"
            type="email"
            placeholder="E-mail"
            maxLength={160}
          />
          <Input name="nc_telefone" placeholder="Telefone" maxLength={30} />
        </fieldset>
      )}
      {tipo === "cliente" && (
        <label className={campo}>
          Cliente
          <select name="cliente" className={seletor} defaultValue="">
            <option value="">Escolha…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={campo}>
        Dia
        <Input name="dia" type="date" required />
      </label>
      <label className={campo}>
        Hora (Brasília)
        <Input name="hora" type="time" required />
      </label>
      <label className={campo}>
        Duração (minutos)
        <Input
          name="duracao"
          type="number"
          min={5}
          max={720}
          defaultValue={60}
        />
      </label>
      <label className={campo}>
        Repetir
        <select
          name="recorrencia"
          className={seletor}
          value={recor}
          onChange={(e) => setRecor(e.target.value as Recorrencia)}
        >
          {RECORRENCIAS.map((r) => (
            <option key={r} value={r}>
              {ROTULO_RECORRENCIA[r]}
            </option>
          ))}
        </select>
      </label>
      {recor !== "nenhuma" && (
        <label className={campo}>
          Quantas reuniões na série
          <Input
            name="repeticoes"
            type="number"
            min={2}
            max={52}
            defaultValue={4}
          />
        </label>
      )}
      <label className={campo}>
        Link da chamada
        <Input
          name="link"
          placeholder="https://meet.google.com/…"
          maxLength={500}
        />
      </label>
      <label className={campo}>
        Local (se presencial)
        <Input name="local" maxLength={200} />
      </label>
      <label className="flex items-start gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="ia" className="mt-1" />
        <span>
          <strong>A IA participa e faz a ata</strong> (precisa do link do Meet,
          Zoom ou Teams). Um bot chamado “Vetor Flow (anotações da reunião)”
          entra na chamada e grava. Avise os participantes de que a reunião é
          gravada.
        </span>
      </label>
      <fieldset className="md:col-span-2">
        <legend className="mb-1 text-sm font-medium">
          Participantes da equipe
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {membros.map((m) => (
            <label key={m.id} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="participantes" value={m.id} />
              {m.nome}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={`${campo} md:col-span-2`}>
        Pauta
        <textarea name="pauta" className={area} maxLength={4000} />
      </label>
      <div className="md:col-span-2">
        <BotaoEnviar>Agendar</BotaoEnviar>
      </div>
    </FormAcao>
  );
}
