"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Upload } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Button } from "@/components/ui/button";
import { LIMITE_REFERENCIA } from "@/lib/referencias";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  adicionarLinks,
  prepararUploadReferencia,
  registrarReferenciaArquivo,
} from "./actions";

/** Envia um arquivo de referência: reserva o caminho, sobe direto ao Storage e registra. */
export async function enviarArquivoReferencia(
  pedidoId: string,
  pecaId: string | null,
  arquivo: File,
): Promise<string | null> {
  if (arquivo.size > LIMITE_REFERENCIA)
    return `${arquivo.name}: maior que 50 MB.`;
  const reserva = await prepararUploadReferencia(pedidoId, arquivo.name);
  if (reserva.erro || !reserva.caminho || !reserva.token)
    return reserva.erro ?? "Não foi possível enviar.";
  const { error } = await criarClienteNavegador()
    .storage.from("arquivos")
    .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, {
      contentType: arquivo.type || undefined,
    });
  if (error) return `${arquivo.name}: o envio falhou. Tente de novo.`;
  const r = await registrarReferenciaArquivo({
    pedido_id: pedidoId,
    peca_id: pecaId,
    caminho: reserva.caminho,
    nome: arquivo.name.slice(0, 200),
    tamanho: arquivo.size,
    tipo_mime: arquivo.type || null,
  });
  return r.erro ?? null;
}

export function AdicionarReferencia({
  pedidoId,
  pecaId,
}: {
  pedidoId: string;
  pecaId: string | null;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{
    tipo: "erro" | "ok" | "andamento";
    texto: string;
  } | null>(null);
  const sufixo = pecaId ?? pedidoId;

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const lista = Array.from(arquivos);
    const falhas: string[] = [];
    for (const [i, arquivo] of lista.entries()) {
      setStatus({
        tipo: "andamento",
        texto: `Enviando ${arquivo.name} (${i + 1} de ${lista.length})…`,
      });
      const erro = await enviarArquivoReferencia(pedidoId, pecaId, arquivo);
      if (erro) falhas.push(erro);
    }
    if (entrada.current) entrada.current.value = "";
    setStatus(
      falhas.length
        ? { tipo: "erro", texto: falhas.join(" ") }
        : {
            tipo: "ok",
            texto:
              lista.length === 1 ? "Arquivo anexado." : "Arquivos anexados.",
          },
    );
    router.refresh();
  }

  const ocupado = status?.tipo === "andamento";
  return (
    <div className="flex flex-col gap-2">
      <FormAcao
        acao={adicionarLinks}
        limparAoSalvar
        mostrarOk
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="pedido_id" value={pedidoId} />
        {pecaId && <input type="hidden" name="peca_id" value={pecaId} />}
        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <label htmlFor={`link-${sufixo}`} className="text-xs font-medium">
            Link (Drive, Pinterest, Instagram, site…)
          </label>
          <input
            id={`link-${sufixo}`}
            name="links"
            required
            placeholder="https://"
            className="h-8 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
          />
        </div>
        <BotaoEnviar variante="outline" className="h-8">
          <Link2 /> Adicionar link
        </BotaoEnviar>
        <input
          ref={entrada}
          type="file"
          multiple
          aria-label="Arquivos de referência"
          className="sr-only"
          onChange={(e) => enviar(e.target.files)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8"
          onClick={() => entrada.current?.click()}
          disabled={ocupado}
        >
          <Upload /> {ocupado ? "Enviando…" : "Anexar arquivo"}
        </Button>
      </FormAcao>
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
