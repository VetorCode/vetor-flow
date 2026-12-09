"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Escolhido = { arquivo: File; previa: string };

const ACEITOS = ["image/png", "image/jpeg"];

/**
 * Área para escolher imagens (PNG ou JPG): clique ou arraste. Mostra uma prévia de cada uma e
 * deixa tirar da lista antes de salvar. Os arquivos seguem no formulário com o `name` dado.
 */
export function CampoImagens({
  name,
  multiplo = false,
  titulo,
  ajuda,
}: {
  name: string;
  multiplo?: boolean;
  titulo: string;
  ajuda: string;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [lista, setLista] = useState<Escolhido[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState("");

  // o formulário limpa depois de salvar: a lista acompanha
  useEffect(() => {
    const form = entrada.current?.form;
    const limpar = () => setLista([]);
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);
  useEffect(
    () => () => lista.forEach((e) => URL.revokeObjectURL(e.previa)),
    [lista],
  );

  function sincronizar(proxima: Escolhido[]) {
    const dt = new DataTransfer();
    proxima.forEach((e) => dt.items.add(e.arquivo));
    if (entrada.current) entrada.current.files = dt.files;
    setLista(proxima);
  }

  function adicionar(arquivos: FileList | File[]) {
    const validos = [...arquivos].filter((a) => ACEITOS.includes(a.type));
    setAviso(
      validos.length < [...arquivos].length
        ? "Só PNG ou JPG. Os outros arquivos foram ignorados."
        : "",
    );
    if (!validos.length) return;
    const novos = validos.map((arquivo) => ({
      arquivo,
      previa: URL.createObjectURL(arquivo),
    }));
    sincronizar(multiplo ? [...lista, ...novos] : novos.slice(0, 1));
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          adicionar(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors focus-within:ring-[3px] focus-within:ring-ring/30 ${
          arrastando
            ? "border-primary bg-accent/60"
            : "border-input hover:border-primary/60 hover:bg-muted/50"
        }`}
      >
        <ImagePlus className="size-6 text-primary" aria-hidden="true" />
        <span className="text-sm font-medium">{titulo}</span>
        <span className="text-[12px] text-muted-foreground">{ajuda}</span>
        <span className="mt-1 rounded-md border bg-card px-3 py-1.5 text-[13px] font-medium">
          {multiplo ? "Escolher arquivos" : "Escolher arquivo"}
        </span>
        <input
          ref={entrada}
          type="file"
          name={name}
          multiple={multiplo}
          accept="image/png,image/jpeg"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) adicionar(e.target.files);
          }}
        />
      </label>

      {aviso && (
        <p role="alert" className="text-[12px] text-destructive">
          {aviso}
        </p>
      )}

      {lista.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Arquivos escolhidos">
          {lista.map((e, i) => (
            <li
              key={e.previa}
              className="relative flex h-16 w-28 items-center justify-center rounded-lg border bg-white p-1.5"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local do arquivo */}
              <img
                src={e.previa}
                alt={e.arquivo.name}
                className="max-h-full max-w-full object-contain"
              />
              <button
                type="button"
                aria-label={`Tirar ${e.arquivo.name}`}
                onClick={() => sincronizar(lista.filter((_, j) => j !== i))}
                className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full border bg-card text-muted-foreground shadow-sm hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
