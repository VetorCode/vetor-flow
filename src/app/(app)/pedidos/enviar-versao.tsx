"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { File as IconeArquivo, FileText, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tipoDeArquivo } from "@/lib/arquivos";
import { LIMITE_VERSAO, tamanhoLegivel } from "@/lib/versoes";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { prepararUploadVersao, registrarVersao } from "./actions";

/**
 * Anexar e depois enviar: escolher (ou arrastar) o arquivo só o separa e mostra a prévia;
 * ele só vai para a peça quando a pessoa clica em Enviar. O envio é em dois passos: o
 * servidor reserva o caminho; o arquivo vai do navegador direto para o Storage; o servidor
 * registra a versão.
 */
export function EnviarVersao({
  pedidoId,
  pecaId,
  peca,
}: {
  pedidoId: string;
  pecaId: string;
  peca: string;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const previaAtual = useRef<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [status, setStatus] = useState<{
    tipo: "erro" | "ok" | "andamento";
    texto: string;
  } | null>(null);

  useEffect(
    () => () => {
      if (previaAtual.current) URL.revokeObjectURL(previaAtual.current);
    },
    [],
  );

  function escolher(arquivos: FileList | File[] | null) {
    const novo = arquivos?.[0];
    if (!novo) return;
    if (novo.size > LIMITE_VERSAO) {
      setStatus({ tipo: "erro", texto: `${novo.name}: maior que 50 MB.` });
      return;
    }
    if (previaAtual.current) URL.revokeObjectURL(previaAtual.current);
    const tipo = tipoDeArquivo(novo.type, novo.name);
    previaAtual.current =
      tipo === "imagem" || tipo === "video" ? URL.createObjectURL(novo) : null;
    setPrevia(previaAtual.current);
    setArquivo(novo);
    setStatus(null);
  }

  function limpar() {
    if (previaAtual.current) URL.revokeObjectURL(previaAtual.current);
    previaAtual.current = null;
    setPrevia(null);
    setArquivo(null);
    setStatus(null);
    if (entrada.current) entrada.current.value = "";
  }

  async function enviar() {
    if (!arquivo) return;
    setStatus({ tipo: "andamento", texto: `Enviando ${arquivo.name}…` });
    const reserva = await prepararUploadVersao(pecaId, arquivo.name);
    if (reserva.erro || !reserva.caminho || !reserva.token) {
      setStatus({
        tipo: "erro",
        texto: reserva.erro ?? "Não foi possível enviar.",
      });
      return;
    }
    const { error } = await criarClienteNavegador()
      .storage.from("arquivos")
      .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, {
        contentType: arquivo.type || undefined,
      });
    if (error) {
      setStatus({
        tipo: "erro",
        texto: `${arquivo.name}: o envio falhou. Tente de novo.`,
      });
      return;
    }
    const r = await registrarVersao({
      pedido_id: pedidoId,
      peca_id: pecaId,
      caminho: reserva.caminho,
      nome: arquivo.name.slice(0, 200),
      tamanho: arquivo.size,
      tipo_mime: arquivo.type || null,
      observacao: observacao.trim() || null,
    });
    if (r.erro) {
      setStatus({ tipo: "erro", texto: r.erro });
      return;
    }
    limpar();
    setObservacao("");
    setStatus({ tipo: "ok", texto: "Arquivo enviado." });
    router.refresh();
  }

  const ocupado = status?.tipo === "andamento";
  const tipo = arquivo ? tipoDeArquivo(arquivo.type, arquivo.name) : null;
  return (
    <div className="flex flex-col gap-3">
      <input
        ref={entrada}
        id={`arq-${pecaId}`}
        type="file"
        aria-label={`Arquivo da nova versão de ${peca}`}
        className="sr-only"
        onChange={(e) => escolher(e.target.files)}
      />

      {!arquivo ? (
        <button
          type="button"
          onClick={() => entrada.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            escolher(e.dataTransfer.files);
          }}
          className={cn(
            "flex flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-sm text-muted-foreground hover:bg-muted/40",
            arrastando && "border-primary bg-primary/5",
          )}
        >
          <Upload className="size-5" />
          <span>
            Arraste o arquivo aqui ou{" "}
            <span className="font-medium text-primary underline">
              procure no computador
            </span>
          </span>
          <span className="text-xs">
            Imagem, vídeo, PDF ou outro arquivo, até 50 MB.
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <div className="flex items-center gap-3">
            <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
              {tipo === "imagem" && previa ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previa} alt="" className="size-full object-contain" />
              ) : tipo === "video" && previa ? (
                <video
                  src={`${previa}#t=0.1`}
                  preload="metadata"
                  muted
                  playsInline
                  className="size-full object-contain"
                />
              ) : tipo === "pdf" ? (
                <FileText className="size-8" />
              ) : (
                <IconeArquivo className="size-8" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="truncate text-sm font-semibold"
                title={arquivo.name}
              >
                {arquivo.name}
              </div>
              <div className="text-xs text-muted-foreground">
                {tamanhoLegivel(arquivo.size)} · ainda não enviado
              </div>
              <button
                type="button"
                onClick={() => entrada.current?.click()}
                disabled={ocupado}
                className="mt-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
              >
                Trocar arquivo
              </button>
            </div>
            <button
              type="button"
              onClick={limpar}
              disabled={ocupado}
              aria-label="Remover o arquivo escolhido"
              title="Remover"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`obs-${pecaId}`} className="text-xs font-medium">
              Observação (opcional)
            </label>
            <input
              id={`obs-${pecaId}`}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              maxLength={1000}
              placeholder="O que mudou nesta versão"
              className="h-8 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={enviar} disabled={ocupado}>
              <Upload /> {ocupado ? "Enviando…" : "Enviar"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={limpar}
              disabled={ocupado}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {status && (
        <p
          role={status.tipo === "erro" ? "alert" : "status"}
          className={cn(
            "text-xs",
            status.tipo === "erro"
              ? "text-destructive"
              : "text-accent-foreground",
          )}
        >
          {status.texto}
        </p>
      )}
    </div>
  );
}
