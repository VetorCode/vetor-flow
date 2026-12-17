"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Download, Trash2 } from "lucide-react";
import { MiniaturaAssinatura } from "@/components/previa-assinatura";
import { Button } from "@/components/ui/button";
import { zipDasAssinaturas } from "@/lib/assinatura-planilha";
import type { EstadoAcao } from "@/lib/erros-banco";
import { cn } from "@/lib/utils";

export type AssinaturaNaFila = {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  publicadaEm: string;
  fundo: string;
  corpo: string;
  html: string;
};

/** Um .html por pessoa, no mesmo formato do Copiar HTML. */
export function baixarZip(itens: AssinaturaNaFila[], nome: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([zipDasAssinaturas(itens) as Uint8Array<ArrayBuffer>], { type: "application/zip" }));
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function FilaDeAssinaturas({ itens, nova, erro, retirar }: {
  itens: AssinaturaNaFila[];
  nova: string | null;
  erro: string | null;
  retirar: (id: string) => Promise<EstadoAcao>;
}) {
  return (
    <section id="fila-de-assinaturas" aria-labelledby="t-fila" className="scroll-mt-4 rounded-xl border border-border/70 bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div className="grid gap-1">
        <h2 id="t-fila" className="flex items-center gap-2 text-base leading-5 font-semibold tracking-tight">
          Assinaturas publicadas
          {itens.length > 0 && <span className="rounded-full bg-muted px-2 py-0.5 text-xs leading-4 font-medium text-muted-foreground tabular-nums">{itens.length}</span>}
        </h2>
        <p className="text-sm leading-5 text-muted-foreground">
          Copie o HTML e cole no campo de código da assinatura do seu e-mail.
        </p>
        </div>
        {itens.length > 1 && (
          <Button type="button" size="sm" variant="outline" onClick={() => baixarZip(itens, "assinaturas.zip")}>
            <Download aria-hidden="true" />Baixar todas (.zip)
          </Button>
        )}
      </div>
      {erro ? <p role="alert" className="p-4 text-sm text-destructive">{erro}</p>
        : itens.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Preencha os dados da pessoa e publique. A assinatura aparece aqui, pronta para copiar.</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {itens.map((item) => <Item key={item.id} item={item} nova={item.id === nova} retirar={retirar} />)}
          </ul>
        )}
    </section>
  );
}

function Item({ item, nova, retirar }: {
  item: AssinaturaNaFila;
  nova: boolean;
  retirar: (id: string) => Promise<EstadoAcao>;
}) {
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState("");
  const [retirando, iniciar] = useTransition();

  async function copiar() {
    setErro("");
    try {
      await navigator.clipboard.writeText(item.html);
      setCopiado(true);
    } catch {
      setCopiado(false);
      setErro("O navegador bloqueou a cópia. Clique na página e tente de novo.");
    }
  }

  function aoRetirar() {
    if (!window.confirm(`Retirar a assinatura de ${item.nome} da fila? E-mails já enviados continuam com as imagens.`)) return;
    iniciar(async () => {
      try {
        const resposta = await retirar(item.id);
        setErro(resposta.erro ?? "");
      } catch {
        setErro("Não foi possível retirar a assinatura. Tente de novo.");
      }
    });
  }

  return (
    <li className={cn("grid items-center gap-4 p-4 transition-colors sm:grid-cols-[224px_minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)_auto]", nova && "bg-accent/50")}>
      <div className="rounded-lg border border-border/70 p-1">
        <MiniaturaAssinatura html={item.corpo} fundo={item.fundo} />
      </div>
      <div className="grid min-w-0 gap-1 text-sm leading-5">
        <p className="font-semibold">{item.nome}</p>
        <p className="truncate text-muted-foreground">{[item.cargo, item.email].filter(Boolean).join(" · ")}</p>
        <p className="text-xs leading-4 text-muted-foreground tabular-nums">Publicada em {item.publicadaEm}</p>
        <p role="status" className="text-xs leading-4 font-medium text-accent-foreground empty:hidden">
          {copiado && "HTML copiado."}
        </p>
        {erro && <p role="alert" className="text-xs leading-4 text-destructive">{erro}</p>}
      </div>
      <div className="flex flex-wrap gap-2 sm:col-start-2 lg:col-start-auto">
        <Button type="button" size="sm" onClick={copiar}>
          {copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}Copiar HTML
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={aoRetirar} disabled={retirando} aria-label={`Retirar a assinatura de ${item.nome}`}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
