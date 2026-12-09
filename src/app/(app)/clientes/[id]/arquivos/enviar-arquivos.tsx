"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { seletor } from "@/lib/estilos";
import { CATEGORIAS_ARQUIVO } from "@/lib/clientes";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { prepararUpload, registrarArquivo } from "../../actions";

const LIMITE = 50 * 1024 * 1024;

/**
 * Envio em dois passos: o servidor reserva o caminho e dá um token de envio;
 * o arquivo vai do navegador direto para o Storage (não passa pelo servidor do app);
 * por fim o servidor registra o arquivo na ficha.
 */
export function EnviarArquivos({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [categoria, setCategoria] = useState("logo");
  const [status, setStatus] = useState<{
    tipo: "erro" | "ok" | "andamento";
    texto: string;
  } | null>(null);

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const supabase = criarClienteNavegador();
    let enviados = 0;
    for (const arquivo of Array.from(arquivos)) {
      if (arquivo.size > LIMITE) {
        setStatus({ tipo: "erro", texto: `${arquivo.name}: maior que 50 MB.` });
        continue;
      }
      setStatus({ tipo: "andamento", texto: `Enviando ${arquivo.name}…` });
      const reserva = await prepararUpload(clienteId, arquivo.name);
      if (reserva.erro || !reserva.caminho || !reserva.token) {
        setStatus({
          tipo: "erro",
          texto: reserva.erro ?? "Não foi possível enviar.",
        });
        return;
      }
      const { error } = await supabase.storage
        .from("arquivos")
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
      const r = await registrarArquivo({
        cliente_id: clienteId,
        caminho: reserva.caminho,
        nome: arquivo.name.slice(0, 200),
        categoria: categoria as keyof typeof CATEGORIAS_ARQUIVO,
        tamanho: arquivo.size,
        tipo_mime: arquivo.type || null,
      });
      if (r.erro) {
        setStatus({ tipo: "erro", texto: r.erro });
        return;
      }
      enviados++;
    }
    if (entrada.current) entrada.current.value = "";
    if (enviados)
      setStatus({
        tipo: "ok",
        texto:
          enviados === 1
            ? "Arquivo enviado."
            : `${enviados} arquivos enviados.`,
      });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-52 flex-col gap-1.5">
          <label htmlFor="categoria" className="text-sm font-medium">
            Categoria
          </label>
          <select
            id="categoria"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className={seletor}
          >
            {Object.entries(CATEGORIAS_ARQUIVO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <input
          ref={entrada}
          id="arquivos"
          type="file"
          multiple
          className="sr-only"
          onChange={(e) => enviar(e.target.files)}
        />
        <Button
          type="button"
          onClick={() => entrada.current?.click()}
          disabled={status?.tipo === "andamento"}
        >
          <Upload />
          {status?.tipo === "andamento" ? "Enviando…" : "Escolher arquivos"}
        </Button>
        <span className="pb-2 text-xs text-muted-foreground">
          Até 50 MB por arquivo.
        </span>
      </div>
      {status && (
        <p
          role={status.tipo === "erro" ? "alert" : "status"}
          className={cn(
            "text-sm",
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
