"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";

const LARGURA_ASSINATURA = 560;

/** Copia com formatação: colar no Gmail ou no Outlook traz a assinatura pronta, não o código. */
export function copiarAssinatura(html: string, texto: string) {
  return navigator.clipboard.write([
    new ClipboardItem({
      "text/html": new Blob([html], { type: "text/html" }),
      "text/plain": new Blob([texto], { type: "text/plain" }),
    }),
  ]);
}

/** Proporção real do logo (largura ÷ altura), medida no navegador. */
export function useProporcaoDaImagem(url?: string | null) {
  const [medida, setMedida] = useState<{ url: string; proporcao: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    const imagem = new Image();
    imagem.onload = () => {
      if (imagem.naturalHeight > 0) setMedida({ url, proporcao: imagem.naturalWidth / imagem.naturalHeight });
    };
    imagem.src = url;
    return () => { imagem.onload = null; };
  }, [url]);
  return medida && medida.url === url ? medida.proporcao : null;
}

/** A assinatura de verdade, reduzida para caber no cartão do modelo. */
export function MiniaturaAssinatura({ html, fundo }: { html: string; fundo: string }) {
  const caixa = useRef<HTMLSpanElement>(null);
  const conteudo = useRef<HTMLSpanElement>(null);
  const [escala, setEscala] = useState(0.27);
  useEffect(() => {
    const [fora, dentro] = [caixa.current, conteudo.current];
    if (!fora || !dentro) return;
    const ajustar = () => setEscala(Math.min(fora.clientWidth / LARGURA_ASSINATURA, fora.clientHeight / (dentro.offsetHeight || 1)));
    const observador = new ResizeObserver(ajustar);
    observador.observe(fora);
    observador.observe(dentro);
    return () => observador.disconnect();
  }, []);
  return (
    <span aria-hidden="true" inert className="block rounded-sm p-2" style={{ backgroundColor: fundo }}>
      <span ref={caixa} className="relative block aspect-[2/1] overflow-hidden">
        <span
          ref={conteudo}
          className="absolute top-1/2 left-1/2 block"
          style={{ width: LARGURA_ASSINATURA, transform: `translate(-50%, -50%) scale(${escala})` }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </span>
    </span>
  );
}

/** Iniciais como PNG: em imagem, o círculo não depende de o programa de e-mail aceitar border-radius. */
export async function imagemDoMonograma({ texto, fundo, cor }: { texto: string; fundo: string; cor: string }) {
  const tela = document.createElement("canvas");
  tela.width = tela.height = 200;
  const desenho = tela.getContext("2d");
  if (!desenho) throw new Error("O navegador não conseguiu desenhar as iniciais.");
  desenho.fillStyle = fundo;
  desenho.fillRect(0, 0, 200, 200);
  desenho.fillStyle = cor;
  desenho.font = "700 68px Arial, Helvetica, sans-serif";
  desenho.textAlign = "center";
  desenho.textBaseline = "alphabetic";
  const { actualBoundingBoxAscent: cima, actualBoundingBoxDescent: baixo } = desenho.measureText(texto);
  desenho.fillText(texto, 100, 100 + (cima - baixo) / 2);
  return new Promise<Blob>((resolve, reject) => {
    tela.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Falha ao gerar as iniciais.")), "image/png");
  });
}

const telas = [
  { valor: "computador", rotulo: "Computador", Icone: Monitor },
  { valor: "celular", rotulo: "Celular", Icone: Smartphone },
] as const;

/** Mostra a assinatura dentro de um e-mail, como o destinatário vai ver. */
export function PreviaAssinatura({ html, remetente, email, titulo, acoes, refConteudo, className }: {
  html: string;
  remetente: string;
  email: string;
  titulo: string;
  acoes?: React.ReactNode;
  refConteudo?: React.Ref<HTMLDivElement>;
  className?: string;
}) {
  const [tela, setTela] = useState<(typeof telas)[number]["valor"]>("computador");
  return (
    <section aria-labelledby="t-previa" className={cn("min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <h3 id="t-previa" className="text-base leading-5 font-semibold tracking-tight">{titulo}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Tamanho da prévia" className="flex rounded-lg bg-muted p-1">
            {telas.map(({ valor, rotulo, Icone }) => (
              <button
                key={valor}
                type="button"
                aria-pressed={tela === valor}
                onClick={() => setTela(valor)}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tela === valor ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icone className="size-3.5" aria-hidden="true" />{rotulo}
              </button>
            ))}
          </div>
          {acoes}
        </div>
      </div>
      <div className="bg-muted/60 p-3 sm:p-6">
        {/* O e-mail é sempre claro: é assim que a assinatura sai, mesmo com o app no tema escuro. */}
        <div className={cn(
          "mx-auto overflow-hidden rounded-lg border border-black/10 bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.05)] transition-[max-width] duration-200 motion-reduce:transition-none",
          tela === "celular" ? "max-w-[375px]" : "max-w-[720px]",
        )}>
          <div className="grid gap-1 border-b border-gray-200 px-4 py-3 text-[13px] leading-[18px] sm:px-6">
            <p className="truncate"><span className="text-gray-500">De </span><span className="font-medium">{remetente}</span>{email && <span className="text-gray-500"> &lt;{email}&gt;</span>}</p>
          </div>
          <div className="p-4 sm:p-6">
            <div aria-hidden="true" className="mb-8 grid gap-2">
              <span className="h-2 w-24 rounded-full bg-gray-200" />
              <span className="mt-2 h-2 w-full rounded-full bg-gray-100" />
              <span className="h-2 w-11/12 rounded-full bg-gray-100" />
              <span className="h-2 w-2/5 rounded-full bg-gray-100" />
            </div>
            <div ref={refConteudo} tabIndex={-1} className="overflow-x-auto outline-none" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </div>
      </div>
    </section>
  );
}
