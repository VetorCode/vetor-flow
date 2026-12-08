"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIMITE_VERSAO } from "@/lib/versoes";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { prepararUploadVersao, registrarVersao } from "./actions";

/**
 * Envio em dois passos: o servidor reserva o caminho e dá um token; o arquivo vai do
 * navegador direto para o Storage; por fim o servidor registra a versão na peça.
 */
export function EnviarVersao({ pedidoId, pecaId, peca }: { pedidoId: string; pecaId: string; peca: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [observacao, setObservacao] = useState("");
  const [status, setStatus] = useState<{ tipo: "erro" | "ok" | "andamento"; texto: string } | null>(null);

  async function enviar(arquivos: FileList | null) {
    const arquivo = arquivos?.[0];
    if (!arquivo) return;
    if (arquivo.size > LIMITE_VERSAO) {
      setStatus({ tipo: "erro", texto: `${arquivo.name}: maior que 50 MB.` });
      return;
    }
    setStatus({ tipo: "andamento", texto: `Enviando ${arquivo.name}…` });
    const reserva = await prepararUploadVersao(pecaId, arquivo.name);
    if (reserva.erro || !reserva.caminho || !reserva.token) {
      setStatus({ tipo: "erro", texto: reserva.erro ?? "Não foi possível enviar." });
      return;
    }
    const { error } = await criarClienteNavegador()
      .storage.from("arquivos")
      .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, { contentType: arquivo.type || undefined });
    if (error) {
      setStatus({ tipo: "erro", texto: `${arquivo.name}: o envio falhou. Tente de novo.` });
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
    if (entrada.current) entrada.current.value = "";
    if (r.erro) {
      setStatus({ tipo: "erro", texto: r.erro });
      return;
    }
    setObservacao("");
    setStatus({ tipo: "ok", texto: "Versão enviada." });
    router.refresh();
  }

  const ocupado = status?.tipo === "andamento";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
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
        <input
          ref={entrada}
          id={`arq-${pecaId}`}
          type="file"
          aria-label={`Arquivo da nova versão de ${peca}`}
          className="sr-only"
          onChange={(e) => enviar(e.target.files)}
        />
        <Button type="button" size="sm" variant="outline" onClick={() => entrada.current?.click()} disabled={ocupado}>
          <Upload /> {ocupado ? "Enviando…" : "Enviar versão"}
        </Button>
      </div>
      {status && (
        <p role={status.tipo === "erro" ? "alert" : "status"} className={cn("text-xs", status.tipo === "erro" ? "text-destructive" : "text-accent-foreground")}>
          {status.texto}
        </p>
      )}
    </div>
  );
}
