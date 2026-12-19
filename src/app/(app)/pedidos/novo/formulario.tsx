"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, X } from "lucide-react";
import { BotaoEnviar } from "@/components/form-acao";
import { Button } from "@/components/ui/button";
import { seletor } from "@/lib/estilos";
import { criarPedido } from "../actions";
import { enviarArquivoReferencia } from "../adicionar-referencia";
import { CamposPedido } from "../campos";
import { SeletorTipos } from "../../portal/pedidos/novo/seletor-tipos";

const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** Novo pedido: dados, links de referência e arquivos. Cria o pedido, sobe os arquivos e abre a tela dele. */
export function FormularioNovoPedido({
  clientes,
  preSelecionado,
}: {
  clientes: { id: string; nome: string }[];
  preSelecionado: string;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; link: string } | null>(
    null,
  );
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    setErro(null);
    setAviso(null);
    setOcupado(true);
    const resultado = await criarPedido({}, new FormData(e.currentTarget));
    if (resultado.erro || !resultado.id) {
      setErro(resultado.erro ?? "Não foi possível criar o pedido.");
      if (resultado.link)
        setAviso({
          texto: "O pedido existe; abra-o para completar.",
          link: resultado.link,
        });
      setOcupado(false);
      return;
    }
    const falhas: string[] = [];
    for (const arquivo of arquivos) {
      const falha = await enviarArquivoReferencia(resultado.id, null, arquivo);
      if (falha) falhas.push(falha);
    }
    if (falhas.length) {
      setErro(
        `O pedido foi criado, mas ${falhas.join(" ")} Anexe de novo na tela do pedido.`,
      );
      setAviso({
        texto: "Abrir o pedido",
        link: resultado.link ?? `/pedidos/${resultado.id}`,
      });
      setOcupado(false);
      return;
    }
    router.push(resultado.link ?? `/pedidos/${resultado.id}`);
  }

  return (
    <form
      onSubmit={enviar}
      className="flex flex-col gap-5 rounded-xl border bg-card p-5"
    >
      <div className="flex max-w-md flex-col gap-1.5">
        <label htmlFor="cliente" className="text-sm font-medium">
          Cliente
        </label>
        <select
          id="cliente"
          name="cliente_id"
          required
          defaultValue={preSelecionado}
          className={seletor}
        >
          <option value="" disabled>
            Escolha…
          </option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>
      <SeletorTipos equipe doContrato={[]} />
      <CamposPedido prefixo="novo" />

      <fieldset className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4">
        <legend className="px-1 text-sm font-semibold">Referências</legend>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="novo-links" className="text-sm font-medium">
            Links
          </label>
          <textarea
            id="novo-links"
            name="links"
            rows={3}
            className={area}
            placeholder={
              "Um por linha: pasta do Drive, Pinterest, Instagram, site do concorrente…"
            }
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Arquivos</span>
          <input
            ref={entrada}
            type="file"
            multiple
            aria-label="Arquivos de referência"
            className="sr-only"
            onChange={(e) => {
              setArquivos((atual) => [
                ...atual,
                ...Array.from(e.target.files ?? []),
              ]);
              if (entrada.current) entrada.current.value = "";
            }}
          />
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => entrada.current?.click()}
            >
              <Paperclip /> Anexar arquivos
            </Button>
          </div>
          {arquivos.length > 0 && (
            <ul className="flex flex-col gap-1">
              {arquivos.map((a, i) => (
                <li
                  key={`${a.name}-${i}`}
                  className="flex items-center gap-2 text-sm"
                >
                  <span className="truncate">{a.name}</span>
                  <button
                    type="button"
                    aria-label={`Tirar ${a.name}`}
                    onClick={() =>
                      setArquivos((atual) => atual.filter((_, j) => j !== i))
                    }
                    className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </fieldset>

      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      {aviso && (
        <a
          href={aviso.link}
          className="w-fit text-sm text-primary hover:underline"
        >
          {aviso.texto}
        </a>
      )}
      <div>
        <BotaoEnviar tamanho="default" disabled={ocupado}>
          {ocupado ? "Criando…" : "Criar pedido"}
        </BotaoEnviar>
      </div>
    </form>
  );
}
