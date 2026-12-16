"use client";

import { Paperclip, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { LIMITE_REFERENCIA } from "@/lib/referencias";
import { criarClienteNavegador } from "@/lib/supabase/client";
import {
  enviarComentario,
  prepararAnexoComentario,
  registrarAnexoComentario,
} from "../comentarios/actions";
import { CaixaComentario, type Mencionavel } from "./caixa-comentario";

/** Escrever um comentário, marcar pessoas com @ e anexar arquivos (equipe e cliente usam o mesmo). */
export function FormularioComentario({
  pecaId,
  pedidoId = null,
  tarefaId = null,
  pessoas,
  placeholder,
  ajuda,
}: {
  pecaId: string;
  pedidoId?: string | null;
  tarefaId?: string | null;
  pessoas: Mencionavel[];
  placeholder: string;
  ajuda?: string;
}) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [andamento, setAndamento] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function escolher(lista: FileList | null) {
    const novos = Array.from(lista ?? []);
    const grandes = novos.filter((f) => f.size > LIMITE_REFERENCIA);
    setArquivos((a) =>
      [...a, ...novos.filter((f) => f.size <= LIMITE_REFERENCIA)].slice(0, 10),
    );
    setErro(
      grandes.length
        ? `${grandes.map((g) => g.name).join(", ")}: maior que 50 MB, não foi anexado.`
        : null,
    );
    if (entrada.current) entrada.current.value = "";
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (andamento) return;
    const dados = new FormData(e.currentTarget);
    setErro(null);
    setAndamento("Enviando…");
    iniciar(async () => {
      const r = await enviarComentario({}, dados);
      if (r.erro || !r.id) {
        setErro(r.erro ?? "Não deu certo. Tente de novo.");
        setAndamento(null);
        return;
      }
      const falhas: string[] = [];
      for (const [i, arquivo] of arquivos.entries()) {
        setAndamento(
          `Enviando ${arquivo.name} (${i + 1} de ${arquivos.length})…`,
        );
        const reserva = await prepararAnexoComentario(
          r.id,
          arquivo.name,
          arquivo.size,
        );
        if (reserva.erro || !reserva.caminho || !reserva.token) {
          falhas.push(
            reserva.erro ?? `${arquivo.name}: não foi possível enviar.`,
          );
          continue;
        }
        const { error } = await criarClienteNavegador()
          .storage.from("arquivos")
          .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, {
            contentType: arquivo.type || undefined,
          });
        if (error) {
          falhas.push(`${arquivo.name}: o envio falhou.`);
          continue;
        }
        const reg = await registrarAnexoComentario({
          comentario: r.id,
          pedido: pedidoId,
          peca: pecaId,
          caminho: reserva.caminho,
          nome: arquivo.name,
          tamanho: arquivo.size,
          tipo_mime: arquivo.type || null,
        });
        if (reg.erro) falhas.push(`${arquivo.name}: ${reg.erro}`);
      }
      formulario.current?.reset();
      setArquivos([]);
      setAndamento(null);
      setErro(falhas.length ? falhas.join(" ") : null);
      router.refresh();
    });
  }

  return (
    <form
      ref={formulario}
      onSubmit={enviar}
      className="flex flex-col gap-2 border-t pt-3"
    >
      <input type="hidden" name="peca_id" value={pecaId} />
      {pedidoId && <input type="hidden" name="pedido_id" value={pedidoId} />}
      {tarefaId && <input type="hidden" name="tarefa_id" value={tarefaId} />}
      <label htmlFor={`com-${pecaId}`} className="sr-only">
        Escreva um comentário
      </label>
      <CaixaComentario
        id={`com-${pecaId}`}
        pessoas={pessoas}
        placeholder={placeholder}
        ajuda={ajuda}
      />
      {arquivos.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {arquivos.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs"
            >
              <span className="max-w-40 truncate">{f.name}</span>
              <button
                type="button"
                aria-label={`Tirar ${f.name}`}
                onClick={() => setArquivos((a) => a.filter((_, j) => j !== i))}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      {andamento && (
        <p role="status" className="text-xs text-muted-foreground">
          {andamento} Não feche esta página.
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <input
          ref={entrada}
          type="file"
          multiple
          hidden
          onChange={(e) => escolher(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          disabled={Boolean(andamento) || arquivos.length >= 10}
          onClick={() => entrada.current?.click()}
        >
          <Paperclip className="size-3.5" aria-hidden="true" />
          Anexar
        </Button>
        <Button
          type="submit"
          size="sm"
          className="h-8"
          disabled={Boolean(andamento)}
        >
          {andamento ? "Enviando…" : "Comentar"}
        </Button>
      </div>
    </form>
  );
}
