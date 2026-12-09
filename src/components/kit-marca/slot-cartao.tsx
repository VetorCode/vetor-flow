"use client";

import { ExternalLink, FileDown, ImagePlus, Link2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { criarClienteNavegador } from "@/lib/supabase/client";
import {
  reservarEnvioMarca,
  registrarMarcaArquivo,
  removerMarcaArquivo,
  salvarLinkManual,
} from "@/lib/kit-marca-actions";
import { validarArquivoDoSlot } from "@/lib/kit-marca";
import { cn } from "@/lib/utils";

export type SlotView = {
  chave: string;
  rotulo: string;
  ajuda: string;
  exts: readonly string[];
  fundo: "claro" | "escuro" | null;
  aceitaLink?: boolean;
};

export type ItemView = {
  id: string;
  nome: string;
  /** Link assinado: prévia (imagens) ou download (os outros). */
  url: string | null;
  link: string | null;
  ehImagem: boolean;
};

/** Uma posição do kit de marca: prévia, envio (clique ou arraste), troca e remoção. */
export function SlotCartao({
  clienteId,
  slot,
  item,
  podeEditar,
}: {
  clienteId: string | null;
  slot: SlotView;
  item: ItemView | null;
  podeEditar: boolean;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [estado, setEstado] = useState<{
    tipo: "erro" | "ok" | "andamento";
    texto: string;
  } | null>(null);
  const formatos = slot.exts.map((e) => e.toUpperCase()).join(" · ");

  async function enviar(arquivos: FileList | File[] | null) {
    const arquivo = arquivos?.[0];
    if (!arquivo) return;
    const problema = validarArquivoDoSlot(
      slot.chave,
      arquivo.name,
      arquivo.size,
    );
    if (problema) return setEstado({ tipo: "erro", texto: problema });
    setEstado({ tipo: "andamento", texto: `Enviando ${arquivo.name}…` });
    const reserva = await reservarEnvioMarca({
      cliente_id: clienteId,
      slot: slot.chave,
      nome: arquivo.name,
      tamanho: arquivo.size,
    });
    if (reserva.erro || !reserva.caminho || !reserva.token)
      return setEstado({
        tipo: "erro",
        texto: reserva.erro ?? "Não foi possível enviar.",
      });
    const { error } = await criarClienteNavegador()
      .storage.from("arquivos")
      .uploadToSignedUrl(reserva.caminho, reserva.token, arquivo, {
        contentType: arquivo.type || undefined,
      });
    if (error)
      return setEstado({
        tipo: "erro",
        texto: "O envio falhou. Tente de novo.",
      });
    const r = await registrarMarcaArquivo({
      cliente_id: clienteId,
      slot: slot.chave as never,
      nome: arquivo.name.slice(0, 200),
      caminho: reserva.caminho,
      tamanho: arquivo.size,
      tipo_mime: arquivo.type || null,
    });
    if (entrada.current) entrada.current.value = "";
    if (r.erro) return setEstado({ tipo: "erro", texto: r.erro });
    setEstado({ tipo: "ok", texto: "Salvo." });
    router.refresh();
  }

  const ocupado = estado?.tipo === "andamento";

  return (
    <section
      aria-label={slot.rotulo}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <header>
        <h3 className="text-sm font-semibold">{slot.rotulo}</h3>
        <p className="text-[12px] text-muted-foreground">{slot.ajuda}</p>
      </header>

      <div
        className={cn(
          "flex h-24 items-center justify-center overflow-hidden rounded-lg border",
          slot.fundo === "escuro"
            ? "border-transparent bg-[#111827]"
            : "bg-white",
        )}
      >
        {item?.ehImagem && item.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
          <img
            src={item.url}
            alt={`${slot.rotulo}: ${item.nome}`}
            className="max-h-full max-w-full object-contain p-2"
          />
        ) : item?.link ? (
          <Link2 className="size-7 text-muted-foreground" aria-hidden="true" />
        ) : item ? (
          <FileDown
            className="size-7 text-muted-foreground"
            aria-hidden="true"
          />
        ) : (
          <span
            className={cn(
              "text-[12px]",
              slot.fundo === "escuro"
                ? "text-slate-400"
                : "text-muted-foreground",
            )}
          >
            Nada enviado
          </span>
        )}
      </div>

      {item && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          <span className="min-w-0 flex-1 truncate" title={item.nome}>
            {item.nome}
          </span>
          {item.link && (
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Abrir link{" "}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
          {!item.ehImagem && item.url && (
            <a
              href={item.url}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Baixar <FileDown className="size-3.5" aria-hidden="true" />
            </a>
          )}
          {podeEditar && (
            <FormAcao acao={removerMarcaArquivo} className="inline">
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="cliente_id" value={clienteId ?? ""} />
              <BotaoEnviar
                variante="ghost"
                aria-label={`Remover ${slot.rotulo}`}
                className="h-7 px-2 text-muted-foreground"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </BotaoEnviar>
            </FormAcao>
          )}
        </div>
      )}

      {podeEditar && (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              enviar(e.dataTransfer.files);
            }}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-3 text-[13px] font-medium transition-colors focus-within:ring-[3px] focus-within:ring-ring/30",
              arrastando
                ? "border-primary bg-accent/60"
                : "border-input hover:border-primary/60 hover:bg-muted/50",
              ocupado && "pointer-events-none opacity-60",
            )}
          >
            <ImagePlus className="size-4 text-primary" aria-hidden="true" />
            {ocupado
              ? "Enviando…"
              : item
                ? `Substituir (${formatos})`
                : `Enviar ${formatos}`}
            <input
              ref={entrada}
              type="file"
              accept={slot.exts.map((e) => `.${e}`).join(",")}
              className="sr-only"
              onChange={(e) => enviar(e.target.files)}
            />
          </label>

          {slot.aceitaLink && (
            <FormAcao
              acao={salvarLinkManual}
              mostrarOk
              className="flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="cliente_id" value={clienteId ?? ""} />
              <label
                htmlFor={`link-${clienteId ?? "agencia"}`}
                className="sr-only"
              >
                Link do manual
              </label>
              <Input
                id={`link-${clienteId ?? "agencia"}`}
                name="link"
                type="url"
                placeholder="ou cole o link: https://…"
                defaultValue={item?.link ?? ""}
                className="h-9 min-w-0 flex-1"
              />
              <BotaoEnviar variante="outline">Salvar link</BotaoEnviar>
            </FormAcao>
          )}
        </>
      )}

      {estado && (
        <p
          role={estado.tipo === "erro" ? "alert" : "status"}
          className={cn(
            "text-[12px]",
            estado.tipo === "erro"
              ? "text-destructive"
              : "text-accent-foreground",
          )}
        >
          {estado.texto}
        </p>
      )}
    </section>
  );
}
