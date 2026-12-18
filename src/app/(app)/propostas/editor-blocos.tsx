"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  LIMITE_IMAGEM_PROPOSTA,
  ROTULO_TIPO_BLOCO,
  type BlocoProposta,
  type SecaoServico,
} from "@/lib/propostas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { prepararUploadImagemProposta } from "./actions";

const campo = "flex flex-col gap-1 text-sm font-medium";
const area =
  "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";

function mover<T>(lista: T[], n: number, delta: number): T[] {
  const m = n + delta;
  if (m < 0 || m >= lista.length) return lista;
  const nova = [...lista];
  [nova[n], nova[m]] = [nova[m]!, nova[n]!];
  return nova;
}

/** Blocos antes dos serviços: leitura do desafio, diagnóstico, nossa proposta, com prints e fotos. */
export function EditorBlocos({
  blocos,
  onChange,
  previas,
}: {
  blocos: BlocoProposta[];
  onChange: (b: BlocoProposta[]) => void;
  /** Endereço de cada imagem que já estava salva (caminho → link temporário). */
  previas: Record<string, string>;
}) {
  // prévia das imagens enviadas nesta sessão (antes de salvar)
  const [locais, setLocais] = useState<Record<string, string>>({});
  const [envio, setEnvio] = useState<{ bloco: number; texto: string } | null>(
    null,
  );

  const set = (n: number, parte: Partial<BlocoProposta>) =>
    onChange(blocos.map((b, k) => (k === n ? { ...b, ...parte } : b)));

  async function enviar(n: number, arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const atuais = blocos[n]!.imagens;
    const novas: BlocoProposta["imagens"] = [];
    const previasNovas: Record<string, string> = {};
    for (const arquivo of Array.from(arquivos)) {
      if (atuais.length + novas.length >= 6) {
        setEnvio({ bloco: n, texto: "Cada bloco aceita até 6 imagens." });
        break;
      }
      if (arquivo.size > LIMITE_IMAGEM_PROPOSTA) {
        setEnvio({ bloco: n, texto: `${arquivo.name}: maior que 8 MB.` });
        continue;
      }
      setEnvio({ bloco: n, texto: `Enviando ${arquivo.name}…` });
      const r = await prepararUploadImagemProposta(arquivo.name);
      if (r.erro || !r.caminho || !r.token) {
        setEnvio({ bloco: n, texto: r.erro ?? "Não foi possível enviar." });
        continue;
      }
      const { error } = await criarClienteNavegador()
        .storage.from("arquivos")
        .uploadToSignedUrl(r.caminho, r.token, arquivo, {
          contentType: arquivo.type || undefined,
        });
      if (error) {
        setEnvio({ bloco: n, texto: `${arquivo.name}: o envio falhou.` });
        continue;
      }
      novas.push({ caminho: r.caminho, legenda: "" });
      previasNovas[r.caminho] = URL.createObjectURL(arquivo);
    }
    if (novas.length) {
      setLocais((x) => ({ ...x, ...previasNovas }));
      set(n, { imagens: [...atuais, ...novas] });
      setEnvio(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-bold">Blocos antes dos serviços</h2>
        <p className="text-sm text-muted-foreground">
          Leitura do desafio, diagnóstico, o momento do cliente. Cada bloco pode
          ter texto e imagens (prints, fotos, gráficos).
        </p>
      </div>
      {blocos.map((b, n) => (
        <Card key={n} className="gap-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className={`${campo} w-40`}>
              Tipo
              <select
                className={seletor}
                value={b.tipo}
                onChange={(e) =>
                  set(n, { tipo: e.target.value as BlocoProposta["tipo"] })
                }
              >
                {(
                  Object.keys(ROTULO_TIPO_BLOCO) as BlocoProposta["tipo"][]
                ).map((t) => (
                  <option key={t} value={t}>
                    {ROTULO_TIPO_BLOCO[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${campo} min-w-56 flex-1`}>
              Título do bloco
              <Input
                value={b.titulo}
                onChange={(e) => set(n, { titulo: e.target.value })}
                maxLength={160}
                placeholder="Ex.: O que vimos no Google e no site"
              />
            </label>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Subir bloco"
                disabled={n === 0}
                onClick={() => onChange(mover(blocos, n, -1))}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Descer bloco"
                disabled={n === blocos.length - 1}
                onClick={() => onChange(mover(blocos, n, 1))}
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Remover bloco"
                onClick={() => onChange(blocos.filter((_, k) => k !== n))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
          <label className={campo}>
            Texto (deixe uma linha em branco entre parágrafos)
            <textarea
              className={area}
              value={b.corpo}
              onChange={(e) => set(n, { corpo: e.target.value })}
              maxLength={8000}
            />
          </label>
          <div className="flex flex-col gap-2">
            {b.imagens.length > 0 && (
              <ul className="grid gap-3 sm:grid-cols-2">
                {b.imagens.map((img, k) => {
                  const src = locais[img.caminho] ?? previas[img.caminho];
                  return (
                    <li
                      key={img.caminho}
                      className="flex flex-col gap-2 rounded-lg border p-2"
                    >
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={src}
                          alt={img.legenda || "Imagem do bloco"}
                          className="max-h-48 w-full rounded object-contain"
                        />
                      ) : (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          Imagem salva
                        </p>
                      )}
                      <div className="flex gap-2">
                        <Input
                          value={img.legenda}
                          maxLength={200}
                          placeholder="Legenda (opcional)"
                          aria-label="Legenda da imagem"
                          onChange={(e) =>
                            set(n, {
                              imagens: b.imagens.map((x, j) =>
                                j === k ? { ...x, legenda: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Remover imagem"
                          onClick={() =>
                            set(n, {
                              imagens: b.imagens.filter((_, j) => j !== k),
                            })
                          }
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
              <ImagePlus className="size-4" />
              Adicionar imagens
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="sr-only"
                onChange={(e) => {
                  void enviar(n, e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {envio?.bloco === n && (
              <p className="text-xs text-muted-foreground" role="status">
                {envio.texto}
              </p>
            )}
          </div>
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() =>
          onChange([
            ...blocos,
            { tipo: "texto", titulo: "", corpo: "", imagens: [] },
          ])
        }
      >
        <Plus className="size-4" /> Adicionar bloco
      </Button>
    </div>
  );
}

/** Seções de um serviço: o cliente abre cada uma no link. */
export function EditorSecoes({
  secoes,
  onChange,
}: {
  secoes: SecaoServico[];
  onChange: (s: SecaoServico[]) => void;
}) {
  const set = (n: number, parte: Partial<SecaoServico>) =>
    onChange(secoes.map((s, k) => (k === n ? { ...s, ...parte } : s)));
  return (
    <div className="flex flex-col gap-2">
      <p className={campo}>Seções do serviço (o cliente abre uma a uma)</p>
      {secoes.map((s, n) => (
        <div key={n} className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex gap-2">
            <Input
              value={s.titulo}
              maxLength={160}
              placeholder="Título da seção"
              aria-label="Título da seção"
              onChange={(e) => set(n, { titulo: e.target.value })}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Subir seção"
              disabled={n === 0}
              onClick={() => onChange(mover(secoes, n, -1))}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Descer seção"
              disabled={n === secoes.length - 1}
              onClick={() => onChange(mover(secoes, n, 1))}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Remover seção"
              onClick={() => onChange(secoes.filter((_, k) => k !== n))}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <textarea
            className={area}
            value={s.texto}
            maxLength={4000}
            placeholder="Texto da seção"
            aria-label="Texto da seção"
            onChange={(e) => set(n, { texto: e.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => onChange([...secoes, { titulo: "", texto: "" }])}
      >
        <Plus className="size-4" /> Adicionar seção
      </Button>
    </div>
  );
}
