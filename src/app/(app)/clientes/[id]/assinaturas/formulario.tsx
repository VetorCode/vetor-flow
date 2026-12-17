"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { renderizarAssinatura, type DadosInstitucionais } from "@/lib/assinatura-email";
import type { EstadoAcao } from "@/lib/erros-banco";

const campos = [
  { nome: "site", rotulo: "Site institucional", max: 500, modo: "url" },
  { nome: "logo_url", rotulo: "Endereço público do logo", max: 500, modo: "url" },
  { nome: "localizacao", rotulo: "Localização", max: 120, modo: "text" },
] as const;

export function FormularioAssinatura({
  empresa, redes, ativa, habilitada, inicial, acao,
}: {
  empresa: string;
  redes: Record<string, unknown>;
  ativa: boolean;
  habilitada: boolean;
  inicial: DadosInstitucionais;
  acao: (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;
}) {
  const [marca, setMarca] = useState(inicial);
  const previa = renderizarAssinatura(empresa, marca, {
    nome: "", email: "", cargo: "", departamento: "", telefone: "",
  }, redes);

  return (
    <section className="flex flex-col gap-5" aria-labelledby="t-assinaturas">
      <div>
        <h2 id="t-assinaturas" className="text-lg font-semibold">Assinaturas de e-mail</h2>
        <p className="text-sm text-muted-foreground">
          Defina a identidade exibida nas assinaturas dos colaboradores de {empresa}.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <FormAcao acao={acao} mostrarOk className="grid gap-4 rounded-xl border bg-card p-5">
          <p className="text-sm font-medium">
            {habilitada && ativa ? "Disponível no portal" : "Indisponível no portal"}
          </p>
          {!ativa && <p className="text-sm text-muted-foreground">A empresa precisa estar ativa para habilitar o gerador.</p>}
          {campos.map(({ nome, rotulo, max, modo }) => (
            <label key={nome} className="grid gap-1.5 text-sm font-medium">
              {rotulo}
              <Input
                name={nome}
                inputMode={modo}
                maxLength={max}
                value={marca[nome]}
                aria-describedby={nome === "logo_url" ? "ajuda-logo-assinatura" : undefined}
                onChange={(event) => setMarca({ ...marca, [nome]: event.target.value })}
              />
              {nome === "logo_url" && (
                <span id="ajuda-logo-assinatura" className="text-xs font-normal text-muted-foreground">
                  Opcional. Use um PNG ou JPEG autorizado para uso público no domínio do site.
                </span>
              )}
            </label>
          ))}
          <label className="grid gap-1.5 text-sm font-medium">
            Rodapé
            <textarea
              name="rodape"
              rows={3}
              maxLength={500}
              className="w-full rounded-md border border-input bg-transparent p-2 font-normal focus-visible:ring-2 focus-visible:ring-ring"
              value={marca.rodape}
              onChange={(event) => setMarca({ ...marca, rodape: event.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <BotaoEnviar name="operacao" value="salvar" variante="outline">Salvar configuração</BotaoEnviar>
            {habilitada ? (
              <BotaoEnviar name="operacao" value="desabilitar" variante="outline">Desabilitar no portal</BotaoEnviar>
            ) : (
              <BotaoEnviar name="operacao" value="habilitar" disabled={!ativa}>Salvar e habilitar</BotaoEnviar>
            )}
          </div>
        </FormAcao>
        <section className="min-w-0 rounded-xl border bg-card p-5" aria-labelledby="t-previa">
          <h3 id="t-previa" className="mb-4 text-sm font-semibold">Prévia da assinatura</h3>
          <div className="overflow-auto rounded-md border bg-white p-4" dangerouslySetInnerHTML={{ __html: previa.html }} />
        </section>
      </div>
    </section>
  );
}
