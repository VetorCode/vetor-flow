"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { erroDaFotoDaAssinatura, TIPOS_FOTO_ASSINATURA } from "@/lib/assinatura-foto-formato";

export type AtualizarFotoAssinatura = (form: FormData) => Promise<
  { erro: string; foto?: never } | { foto: string | null; erro?: never }
>;

export function FotoAssinatura({ foto, aoAlterar, publicar, aoAguardar }: {
  foto: string | null;
  aoAlterar: (url: string | null) => void;
  publicar?: AtualizarFotoAssinatura;
  aoAguardar?: (aguardando: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [imagemLocal, setImagemLocal] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enquadrando, setEnquadrando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (imagemLocal) return () => URL.revokeObjectURL(imagemLocal);
  }, [imagemLocal]);

  async function selecionar(escolhida: File) {
    setAviso("");
    const problema = erroDaFotoDaAssinatura(escolhida);
    setErro(problema ?? "");
    if (problema) {
      if (input.current) input.current.value = "";
      setArquivo(null);
      return;
    }
    setEnquadrando(true);
    aoAguardar?.(true);
    setArquivo(null);
    try {
      const { enquadrarFotoDaAssinatura } = await import("@/lib/assinatura-rosto");
      const { foto: recortada, enquadramento } = await enquadrarFotoDaAssinatura(escolhida);
      if (!input.current) return;
      if (publicar) {
        setArquivo(recortada);
      } else {
        const url = URL.createObjectURL(recortada);
        setImagemLocal(url);
        aoAlterar(url);
      }
      if (enquadramento === "central") setAviso("Nenhum rosto detectado. A foto foi recortada pelo centro.");
      if (enquadramento === "indisponivel") setAviso("A detecção de rosto está indisponível. A foto foi recortada pelo centro.");
    } catch {
      setErro("Não foi possível abrir essa foto. Escolha outra imagem.");
      if (input.current) input.current.value = "";
    } finally {
      setEnquadrando(false);
      aoAguardar?.(false);
    }
  }

  async function salvar(remover: boolean) {
    if (enviando || enquadrando || (!remover && !arquivo)) return;
    if (!publicar) {
      setImagemLocal(null);
      aoAlterar(null);
      if (input.current) input.current.value = "";
      setErro("");
      return;
    }

    setEnviando(true);
    aoAguardar?.(true);
    setErro("");
    setAviso("");
    const form = new FormData();
    if (remover) form.set("operacao", "remover");
    else if (arquivo) form.set("foto", arquivo);

    try {
      const resposta = await publicar(form);
      if ("erro" in resposta && resposta.erro) {
        setErro(resposta.erro);
        return;
      }
      aoAlterar(resposta.foto ?? null);
      setArquivo(null);
      if (input.current) input.current.value = "";
      setAviso(remover ? "Foto removida." : "Foto da assinatura atualizada.");
    } catch {
      setErro("Não foi possível atualizar a foto. Tente novamente.");
    } finally {
      setEnviando(false);
      aoAguardar?.(false);
    }
  }

  const ocupado = enviando || enquadrando;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full border border-border/70 bg-muted text-muted-foreground">
          {ocupado ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            // eslint-disable-next-line @next/next/no-img-element
            : foto ? <img src={foto} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
              : <UserRound className="size-6" aria-hidden="true" />}
        </span>
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-semibold transition-colors hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <Camera className="size-4" aria-hidden="true" />
              {foto || arquivo ? "Trocar foto" : "Escolher foto"}
              <input ref={input} type="file" className="sr-only" accept={TIPOS_FOTO_ASSINATURA.join(",")} disabled={ocupado}
                onChange={(event) => {
                  const escolhida = event.target.files?.[0];
                  if (escolhida) selecionar(escolhida);
                  else setArquivo(null);
                }}
              />
            </label>
            {foto && (
              <Button type="button" variant="ghost" size="sm" onClick={() => salvar(true)} disabled={ocupado}>Remover</Button>
            )}
          </div>
          <p className="text-xs leading-4 text-muted-foreground">
            {publicar ? "JPG, PNG ou WebP, até 3 MB. Fica visível a quem receber o e-mail." : "JPG, PNG ou WebP, até 3 MB. Ao publicar, fica visível a quem receber o e-mail."}
          </p>
        </div>
      </div>
      {publicar && arquivo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
          Foto pronta para usar.
          <Button type="button" size="sm" onClick={() => salvar(false)} disabled={ocupado}>Enviar foto</Button>
        </div>
      )}
      {enquadrando && <p role="status" className="text-sm text-muted-foreground">Enquadrando a foto…</p>}
      {enviando && <p role="status" className="text-sm text-muted-foreground">Atualizando foto…</p>}
      {aviso && <p role="status" className="text-sm text-muted-foreground">{aviso}</p>}
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </div>
  );
}
