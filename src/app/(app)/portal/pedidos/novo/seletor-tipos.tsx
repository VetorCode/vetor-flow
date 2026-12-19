"use client";

import { useState } from "react";
import { Check, Clapperboard, Palette, Share2, Shapes } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { TipoDoFormato, TipoPeca } from "@/lib/tipos-peca";
import { cn } from "@/lib/utils";

const GRUPOS = [
  {
    chave: "social",
    rotulo: "Social Media",
    ajuda: "Posts, stories, carrosséis",
    Icone: Share2,
  },
  {
    chave: "design",
    rotulo: "Design",
    ajuda: "Artes digitais ou impressas",
    Icone: Palette,
  },
  {
    chave: "video",
    rotulo: "Vídeo",
    ajuda: "Filmes, Reels, motion",
    Icone: Clapperboard,
  },
] as const;

const DESIGN: { chave: TipoPeca; rotulo: string }[] = [
  { chave: "design_digital", rotulo: "Digital" },
  { chave: "design_impresso", rotulo: "Impresso" },
  { chave: "design_ambos", rotulo: "Digital e impresso" },
];

/**
 * O cliente escolhe o tipo de peça entre o que o contrato já cobre (ou "outro formato").
 * O atendimento confirma o tipo de cada peça na triagem.
 */
export function SeletorTipos({
  doContrato,
  equipe = false,
}: {
  /** Equipe criando o pedido pelo cliente: textos em terceira pessoa. */
  equipe?: boolean;
  /** Tipos que o contrato ativo da empresa escolhida cobre (vazio: o contrato não define). */
  doContrato: TipoDoFormato[];
}) {
  const visiveis = GRUPOS.filter(
    (g) => !doContrato.length || doContrato.includes(g.chave as TipoDoFormato),
  );
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [variacao, setVariacao] = useState<TipoPeca>("design_digital");
  const [outro, setOutro] = useState(false);
  const alternar = (chave: string) =>
    setMarcados((m) => ({ ...m, [chave]: !m[chave] }));

  const valores: TipoPeca[] = [
    ...(marcados.social ? (["social"] as TipoPeca[]) : []),
    ...(marcados.design ? [variacao] : []),
    ...(marcados.video ? (["video"] as TipoPeca[]) : []),
    ...(outro ? (["outros"] as TipoPeca[]) : []),
  ];

  const card = (ativo: boolean) =>
    cn(
      "flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors",
      ativo
        ? "border-primary bg-primary/5"
        : "border-border bg-card hover:border-primary/40",
    );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm leading-none font-medium">
        {equipe
          ? "Que tipo de peça o cliente precisa?"
          : "Que tipo de peça você precisa?"}
      </legend>
      <p className="text-xs text-muted-foreground">
        {equipe
          ? "Pode marcar mais de um. O atendimento confirma o tipo de cada peça na triagem."
          : doContrato.length
            ? "Estes são os tipos do seu contrato. Pode marcar mais de um. O atendimento confirma na análise do pedido."
            : "Pode marcar mais de um. O atendimento confirma na análise do pedido."}
      </p>
      {valores.map((v) => (
        <input key={v} type="hidden" name="tipos" value={v} />
      ))}
      <div className="grid gap-2 sm:grid-cols-2">
        {visiveis.map(({ chave, rotulo, ajuda, Icone }) => {
          const ativo = Boolean(marcados[chave]);
          return (
            <div key={chave} className="flex flex-col gap-2">
              <button
                type="button"
                aria-pressed={ativo}
                onClick={() => alternar(chave)}
                className={card(ativo)}
              >
                <Icone className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold">{rotulo}</span>
                  <span className="text-xs text-muted-foreground">{ajuda}</span>
                </span>
                {ativo && <Check className="size-4 text-primary" />}
              </button>
              {chave === "design" && ativo && (
                <div
                  role="radiogroup"
                  aria-label="Para onde vai o design"
                  className="flex flex-wrap gap-1.5 pl-1"
                >
                  {DESIGN.map((d) => (
                    <button
                      key={d.chave}
                      type="button"
                      role="radio"
                      aria-checked={variacao === d.chave}
                      onClick={() => setVariacao(d.chave)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        variacao === d.chave
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card hover:border-primary/40",
                      )}
                    >
                      {d.rotulo}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-pressed={outro}
            onClick={() => setOutro((o) => !o)}
            className={card(outro)}
          >
            <Shapes className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">Outro formato</span>
              <span className="text-xs text-muted-foreground">
                Algo que não está nas opções
              </span>
            </span>
            {outro && <Check className="size-4 text-primary" />}
          </button>
          {outro && (
            <Input
              name="tipo_outro"
              maxLength={200}
              placeholder="Descreva o formato (ex.: adesivo para vitrine)"
              aria-label="Descreva o outro formato"
            />
          )}
        </div>
      </div>
    </fieldset>
  );
}
