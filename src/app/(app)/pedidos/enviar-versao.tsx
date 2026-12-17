"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  File as IconeArquivo,
  FileText,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { tipoDeArquivo } from "@/lib/arquivos";
import { LIMITE_VERSAO, tamanhoLegivel } from "@/lib/versoes";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  anexarArquivoVersao,
  prepararUploadVersao,
  registrarVersao,
} from "./actions";

const MAXIMO_ARQUIVOS = 30;

type Escolhido = { file: File; previa: string | null };

/**
 * Anexar e depois enviar: escolher (ou arrastar) um ou vários arquivos só os separa e mostra a prévia;
 * eles só vão para a peça quando a pessoa clica em Enviar. Vários arquivos formam uma única versão
 * (um carrossel, uma sequência de stories), na ordem da lista. O envio é em passos: o servidor reserva
 * o caminho; o arquivo vai do navegador direto para o Storage; o servidor registra a versão.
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
  const previasAtuais = useRef<string[]>([]);
  const [lista, setLista] = useState<Escolhido[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [status, setStatus] = useState<{
    tipo: "erro" | "ok" | "andamento";
    texto: string;
  } | null>(null);

  useEffect(
    () => () => {
      for (const u of previasAtuais.current) URL.revokeObjectURL(u);
    },
    [],
  );

  function escolher(arquivos: FileList | File[] | null) {
    const novos = Array.from(arquivos ?? []);
    if (!novos.length) return;
    const grandes = novos.filter((f) => f.size > LIMITE_VERSAO);
    const aceitos = novos
      .filter((f) => f.size <= LIMITE_VERSAO)
      .slice(0, Math.max(0, MAXIMO_ARQUIVOS - lista.length))
      .map((file) => {
        const tipo = tipoDeArquivo(file.type, file.name);
        const previa =
          tipo === "imagem" || tipo === "video"
            ? URL.createObjectURL(file)
            : null;
        if (previa) previasAtuais.current.push(previa);
        return { file, previa };
      });
    setLista((l) => [...l, ...aceitos]);
    setStatus(
      grandes.length
        ? {
            tipo: "erro",
            texto: `${grandes.map((g) => g.name).join(", ")}: maior que 50 MB, não foi anexado.`,
          }
        : null,
    );
    if (entrada.current) entrada.current.value = "";
  }

  function tirar(i: number) {
    const item = lista[i];
    if (item?.previa) URL.revokeObjectURL(item.previa);
    setLista((l) => l.filter((_, j) => j !== i));
  }

  function mover(i: number, delta: -1 | 1) {
    setLista((l) => {
      const j = i + delta;
      if (j < 0 || j >= l.length) return l;
      const nova = [...l];
      [nova[i], nova[j]] = [nova[j], nova[i]];
      return nova;
    });
  }

  function limpar() {
    for (const u of previasAtuais.current) URL.revokeObjectURL(u);
    previasAtuais.current = [];
    setLista([]);
    setStatus(null);
    if (entrada.current) entrada.current.value = "";
  }

  /** Reserva o caminho e sobe o arquivo ao Storage; devolve o que precisa para registrar. */
  async function subir(arquivo: File) {
    const reserva = await prepararUploadVersao(pecaId, arquivo.name);
    if (reserva.erro || !reserva.caminho || !reserva.token)
      return { erro: reserva.erro ?? "Não foi possível enviar." };
    const { error } = await criarClienteNavegador()
      .storage.from("arquivos")
      .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, {
        contentType: arquivo.type || undefined,
      });
    if (error)
      return { erro: `${arquivo.name}: o envio falhou. Tente de novo.` };
    return { caminho: reserva.caminho };
  }

  async function enviar() {
    if (!lista.length) return;
    const total = lista.length;
    const primeiro = lista[0].file;
    setStatus({
      tipo: "andamento",
      texto:
        total > 1 ? `Enviando 1 de ${total}…` : `Enviando ${primeiro.name}…`,
    });
    const s1 = await subir(primeiro);
    if (!s1.caminho) {
      setStatus({ tipo: "erro", texto: s1.erro ?? "Não foi possível enviar." });
      return;
    }
    const r = await registrarVersao({
      pedido_id: pedidoId,
      peca_id: pecaId,
      caminho: s1.caminho,
      nome: primeiro.name.slice(0, 200),
      tamanho: primeiro.size,
      tipo_mime: primeiro.type || null,
      observacao: observacao.trim() || null,
    });
    if (r.erro || !r.id) {
      setStatus({ tipo: "erro", texto: r.erro ?? "Não foi possível enviar." });
      return;
    }
    const falhas: string[] = [];
    for (const [i, { file }] of lista.slice(1).entries()) {
      setStatus({ tipo: "andamento", texto: `Enviando ${i + 2} de ${total}…` });
      const s = await subir(file);
      if (!s.caminho) {
        falhas.push(s.erro ?? `${file.name}: não foi possível enviar.`);
        continue;
      }
      const a = await anexarArquivoVersao({
        pedido_id: pedidoId,
        versao_id: r.id,
        caminho: s.caminho,
        nome: file.name,
        tamanho: file.size,
        tipo_mime: file.type || null,
      });
      if (a.erro) falhas.push(`${file.name}: ${a.erro}`);
    }
    limpar();
    setObservacao("");
    setStatus(
      falhas.length
        ? {
            tipo: "erro",
            texto: `A versão foi enviada, mas estes arquivos falharam: ${falhas.join(" ")}`,
          }
        : {
            tipo: "ok",
            texto:
              total > 1 ? `${total} arquivos enviados.` : "Arquivo enviado.",
          },
    );
    router.refresh();
  }

  const ocupado = status?.tipo === "andamento";
  return (
    <div className="flex flex-col gap-3">
      <input
        ref={entrada}
        id={`arq-${pecaId}`}
        type="file"
        multiple
        aria-label={`Arquivos da nova versão de ${peca}`}
        className="sr-only"
        onChange={(e) => escolher(e.target.files)}
      />

      {lista.length === 0 ? (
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
            Arraste os arquivos aqui ou{" "}
            <span className="font-medium text-primary underline">
              procure no computador
            </span>
          </span>
          <span className="text-xs">
            Pode escolher vários de uma vez (carrossel, stories): viram uma
            versão só. Até 30 arquivos de 50 MB.
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
          <ol className="flex flex-col gap-2">
            {lista.map(({ file, previa }, i) => {
              const tipo = tipoDeArquivo(file.type, file.name);
              return (
                <li
                  key={`${file.name}-${file.size}-${i}`}
                  className="flex items-center gap-3"
                >
                  <span className="w-5 text-center text-xs font-semibold text-muted-foreground">
                    {i + 1}
                  </span>
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                    {tipo === "imagem" && previa ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previa}
                        alt=""
                        className="size-full object-contain"
                      />
                    ) : tipo === "video" && previa ? (
                      <video
                        src={`${previa}#t=0.1`}
                        preload="metadata"
                        muted
                        playsInline
                        className="size-full object-contain"
                      />
                    ) : tipo === "pdf" ? (
                      <FileText className="size-6" />
                    ) : (
                      <IconeArquivo className="size-6" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-sm font-medium"
                      title={file.name}
                    >
                      {file.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {tamanhoLegivel(file.size)} · ainda não enviado
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => mover(i, -1)}
                      disabled={ocupado || i === 0}
                      aria-label={`Subir ${file.name} na ordem`}
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => mover(i, 1)}
                      disabled={ocupado || i === lista.length - 1}
                      aria-label={`Descer ${file.name} na ordem`}
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                    >
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => tirar(i)}
                      disabled={ocupado}
                      aria-label={`Remover ${file.name}`}
                      title="Remover"
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            disabled={ocupado || lista.length >= MAXIMO_ARQUIVOS}
            className="self-start text-xs font-medium text-primary hover:underline disabled:opacity-50"
          >
            + Adicionar mais arquivos
          </button>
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
              <Upload />{" "}
              {ocupado
                ? "Enviando…"
                : lista.length > 1
                  ? `Enviar ${lista.length} arquivos`
                  : "Enviar"}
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
