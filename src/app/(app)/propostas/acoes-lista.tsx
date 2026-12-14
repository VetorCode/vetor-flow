"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { ROTULO_STATUS_PROPOSTA, type StatusProposta } from "@/lib/propostas";
import { duplicarProposta, mudarStatusProposta } from "./actions";

const MUDAVEIS: StatusProposta[] = [
  "rascunho",
  "aguardando",
  "enviada",
  "em_alteracao",
];

/** Troca o status comercial sem sair da lista. Aprovar e recusar ficam no detalhe. */
export function SeletorStatus({
  id,
  status,
}: {
  id: string;
  status: StatusProposta;
}) {
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  if (status === "aprovada") return null;
  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label="Mudar status"
        className="h-8 rounded-md border border-input bg-card px-2 text-xs"
        value={status === "recusada" ? "" : status}
        disabled={pendente}
        onChange={(e) => {
          const novo = e.target.value;
          if (!novo) return;
          setErro("");
          iniciar(async () => {
            const r = await mudarStatusProposta(id, novo);
            if (r.erro) setErro(r.erro);
          });
        }}
      >
        {status === "recusada" && <option value="">Reabrir como…</option>}
        {MUDAVEIS.map((s) => (
          <option key={s} value={s}>
            {ROTULO_STATUS_PROPOSTA[s]}
          </option>
        ))}
      </select>
      {erro && (
        <p role="alert" className="max-w-48 text-xs text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}

export function CopiarLink({ slug }: { slug: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            `${window.location.origin}/p/${slug}`,
          );
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        } catch {
          window.prompt("Copie o link:", `${window.location.origin}/p/${slug}`);
        }
      }}
    >
      {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copiado ? "Link copiado" : "Copiar link"}
    </Button>
  );
}

export function Duplicar({ id }: { id: string }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto)
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => setAberto(true)}
      >
        Duplicar
      </Button>
    );
  return (
    <FormAcao
      acao={duplicarProposta}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <Input
        name="prospecto"
        required
        minLength={2}
        maxLength={120}
        placeholder="Empresa da cópia"
        aria-label="Empresa da cópia"
        className="h-8 w-48"
      />
      <BotaoEnviar>Criar cópia</BotaoEnviar>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => setAberto(false)}
      >
        Cancelar
      </Button>
    </FormAcao>
  );
}
