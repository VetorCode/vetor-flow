"use client";

import { useEffect, useRef, useState } from "react";
import { unzipSync } from "fflate";
import { AlertCircle, Check, Download, FileSpreadsheet, ImagePlus, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { erroDaFotoDaAssinatura } from "@/lib/assinatura-foto-formato";
import {
  chaveDaFoto, lerCsv, lerXlsx, MODELO_DA_PLANILHA, pessoasDaPlanilha, type PessoaDaPlanilha,
} from "@/lib/assinatura-planilha";
import type { EstadoAcao } from "@/lib/erros-banco";
import { cn } from "@/lib/utils";

type Situacao = { tipo: "pronta" } | { tipo: "problema"; motivo: string } | { tipo: "publicando" }
  | { tipo: "publicada"; id: string } | { tipo: "falhou"; motivo: string };
export type PessoaDoLote = PessoaDaPlanilha & { arquivoDaFoto: File | null; urlDaFoto: string | null; situacao: Situacao };
export type EnviarPessoa = (pessoa: PessoaDaPlanilha, foto: Blob | null) => Promise<EstadoAcao>;

const LIMITE_DO_ZIP = 60 * 1024 * 1024;
const TIPOS_POR_EXTENSAO: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function situacaoInicial(pessoa: PessoaDaPlanilha, fotos: Map<string, File>): Situacao {
  if (pessoa.erro) return { tipo: "problema", motivo: pessoa.erro };
  if (pessoa.foto && !fotos.has(chaveDaFoto(pessoa.foto))) return { tipo: "problema", motivo: `Falta a foto ${pessoa.foto}.` };
  return { tipo: "pronta" };
}

async function fotosDosArquivos(arquivos: File[]) {
  const fotos = new Map<string, File>();
  const avisos: string[] = [];
  const guardar = (foto: File) => {
    const erro = erroDaFotoDaAssinatura(foto);
    if (erro) avisos.push(`${foto.name}: ${erro}`);
    else fotos.set(chaveDaFoto(foto.name), foto);
  };
  for (const arquivo of arquivos) {
    if (!/\.zip$/i.test(arquivo.name)) { guardar(arquivo); continue; }
    if (arquivo.size > LIMITE_DO_ZIP) { avisos.push(`${arquivo.name}: o .zip pode ter até 60 MB.`); continue; }
    try {
      const conteudo = unzipSync(new Uint8Array(await arquivo.arrayBuffer()), {
        filter: ({ name }) => !name.startsWith("__MACOSX/") && /\.(jpe?g|png|webp)$/i.test(name),
      });
      for (const [nome, bytes] of Object.entries(conteudo)) {
        const extensao = nome.split(".").pop()!.toLowerCase();
        guardar(new File([bytes as Uint8Array<ArrayBuffer>], nome.split("/").pop()!, { type: TIPOS_POR_EXTENSAO[extensao] }));
      }
    } catch {
      avisos.push(`${arquivo.name}: não foi possível abrir o .zip.`);
    }
  }
  return { fotos, avisos };
}

export function useLote() {
  const [planilha, setPlanilha] = useState<string | null>(null);
  const [pessoas, setPessoas] = useState<PessoaDoLote[]>([]);
  const [fotos, setFotos] = useState(new Map<string, File>());
  const [aviso, setAviso] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [publicadas, setPublicadas] = useState<string[]>([]);

  // Um endereço por foto, criado uma vez e liberado ao descartar a planilha.
  const enderecos = useRef(new Map<File, string>());
  const enderecoDa = (arquivo: File | null) => {
    if (!arquivo) return null;
    if (!enderecos.current.has(arquivo)) enderecos.current.set(arquivo, URL.createObjectURL(arquivo));
    return enderecos.current.get(arquivo)!;
  };
  useEffect(() => () => { for (const url of enderecos.current.values()) URL.revokeObjectURL(url); }, []);

  const reavaliar = (lista: PessoaDaPlanilha[], mapa: Map<string, File>) => lista.map((pessoa) => {
    const arquivoDaFoto = pessoa.foto ? mapa.get(chaveDaFoto(pessoa.foto)) ?? null : null;
    return { ...pessoa, arquivoDaFoto, urlDaFoto: enderecoDa(arquivoDaFoto), situacao: situacaoInicial(pessoa, mapa) };
  });

  async function carregarPlanilha(arquivo: File) {
    setAviso("");
    setPublicadas([]);
    try {
      const linhas = /\.xlsx$/i.test(arquivo.name) ? lerXlsx(new Uint8Array(await arquivo.arrayBuffer()))
        : /\.(csv|txt)$/i.test(arquivo.name) ? lerCsv(await arquivo.text())
          : null;
      if (!linhas) { setAviso("Envie a planilha em .xlsx ou .csv."); return; }
      const lida = pessoasDaPlanilha(linhas);
      if ("erro" in lida) { setAviso(lida.erro ?? ""); return; }
      setPlanilha(arquivo.name);
      setPessoas(reavaliar(lida.pessoas, fotos));
    } catch {
      setAviso("Não foi possível ler essa planilha. Salve como .xlsx ou .csv e envie de novo.");
    }
  }

  async function carregarFotos(arquivos: File[]) {
    const { fotos: novas, avisos } = await fotosDosArquivos(arquivos);
    const mapa = new Map([...fotos, ...novas]);
    setFotos(mapa);
    setPessoas((atuais) => reavaliar(atuais, mapa).map((pessoa, i) =>
      atuais[i]?.situacao.tipo === "publicada" ? { ...pessoa, situacao: atuais[i].situacao } : pessoa));
    setAviso(avisos.length ? `Fotos ignoradas: ${avisos.slice(0, 3).join(" ")}${avisos.length > 3 ? ` E mais ${avisos.length - 3}.` : ""}` : "");
  }

  function limpar() {
    for (const url of enderecos.current.values()) URL.revokeObjectURL(url);
    enderecos.current.clear();
    setPlanilha(null);
    setPessoas([]);
    setFotos(new Map());
    setAviso("");
    setPublicadas([]);
  }

  /** Publica as prontas e as que falharam, duas por vez; uma falha não interrompe as outras. */
  async function publicar(enviar: EnviarPessoa) {
    const fila = pessoas.map((pessoa, i) => ({ pessoa, i }))
      .filter(({ pessoa }) => pessoa.situacao.tipo === "pronta" || pessoa.situacao.tipo === "falhou");
    if (!fila.length || publicando) return;
    setPublicando(true);
    const mudar = (i: number, situacao: Situacao) =>
      setPessoas((atuais) => atuais.map((pessoa, j) => (j === i ? { ...pessoa, situacao } : pessoa)));
    const novas: string[] = [];
    const { enquadrarFotoDaAssinatura } = await import("@/lib/assinatura-rosto");
    async function trabalhar() {
      for (let item = fila.shift(); item; item = fila.shift()) {
        const { pessoa, i } = item;
        mudar(i, { tipo: "publicando" });
        try {
          const foto = pessoa.arquivoDaFoto ? (await enquadrarFotoDaAssinatura(pessoa.arquivoDaFoto)).foto : null;
          const resposta = await enviar(pessoa, foto);
          if (resposta.id) {
            novas.push(resposta.id);
            mudar(i, { tipo: "publicada", id: resposta.id });
          } else mudar(i, { tipo: "falhou", motivo: resposta.erro ?? "Não foi possível publicar." });
        } catch {
          mudar(i, { tipo: "falhou", motivo: "Não foi possível publicar. Tente de novo." });
        }
      }
    }
    await Promise.all([trabalhar(), trabalhar()]);
    setPublicadas((atuais) => [...atuais, ...novas]);
    setPublicando(false);
  }

  const contar = (tipo: Situacao["tipo"]) => pessoas.filter((pessoa) => pessoa.situacao.tipo === tipo).length;
  return {
    planilha, pessoas, fotos, aviso, publicando, publicadas,
    aPublicar: contar("pronta") + contar("falhou"),
    feitas: contar("publicada"),
    problemas: contar("problema"),
    falhas: contar("falhou"),
    carregarPlanilha, carregarFotos, limpar, publicar,
  };
}

function baixarModelo() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([MODELO_DA_PLANILHA], { type: "text/csv;charset=utf-8" }));
  link.download = "modelo-assinaturas.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Miniatura({ pessoa }: { pessoa: PessoaDoLote }) {
  const iniciais = pessoa.nome.split(/\s+/).filter(Boolean).map((parte) => parte[0]).filter((_, i, todas) => i === 0 || i === todas.length - 1).join("").toUpperCase();
  return (
    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[11px] leading-none font-semibold text-muted-foreground">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {pessoa.urlDaFoto ? <img src={pessoa.urlDaFoto} alt="" className="size-full object-cover" /> : iniciais || "?"}
    </span>
  );
}

const rotuloDaSituacao: Record<Situacao["tipo"], string> = {
  pronta: "Pronta", problema: "Corrigir", publicando: "Publicando", publicada: "Publicada", falhou: "Falhou",
};

export function PainelDoLote({ lote, aoVer, aoBaixar }: {
  lote: ReturnType<typeof useLote>;
  aoVer: (pessoa: PessoaDoLote) => void;
  aoBaixar: (ids: string[]) => void;
}) {
  const entradaDaPlanilha = useRef<HTMLInputElement>(null);
  const entradaDasFotos = useRef<HTMLInputElement>(null);
  const [selecionada, setSelecionada] = useState<number | null>(null);
  const botao = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-semibold transition-colors hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:ring-2 has-focus-visible:ring-ring";

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className={botao}>
            <FileSpreadsheet className="size-4" aria-hidden="true" />
            {lote.planilha ? "Trocar planilha" : "Escolher planilha"}
            <input ref={entradaDaPlanilha} type="file" className="sr-only" accept=".xlsx,.csv,text/csv" disabled={lote.publicando}
              onChange={(event) => {
                const arquivo = event.target.files?.[0];
                if (arquivo) lote.carregarPlanilha(arquivo).then(() => setSelecionada(null));
                event.target.value = "";
              }} />
          </label>
          <label className={botao}>
            <ImagePlus className="size-4" aria-hidden="true" />
            Fotos
            <input ref={entradaDasFotos} type="file" multiple className="sr-only" accept="image/jpeg,image/png,image/webp,.zip" disabled={lote.publicando}
              onChange={(event) => {
                const arquivos = [...event.target.files ?? []];
                if (arquivos.length) lote.carregarFotos(arquivos);
                event.target.value = "";
              }} />
          </label>
          {lote.planilha && (
            <Button type="button" variant="ghost" size="sm" onClick={lote.limpar} disabled={lote.publicando} aria-label="Descartar planilha">
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
        <p className="text-xs leading-4 text-muted-foreground">
          Excel (.xlsx) ou .csv com as colunas nome, email, cargo, departamento, telefone e foto. Na coluna foto vai o nome do arquivo, e as fotos sobem soltas ou num .zip.{" "}
          <button type="button" onClick={baixarModelo} className="font-medium text-primary underline underline-offset-2">Baixar modelo</button>
        </p>
        {lote.aviso && <p role="alert" className="text-sm leading-5 text-destructive">{lote.aviso}</p>}
      </div>

      {lote.planilha && (
        <div className="grid gap-2">
          <p className="text-sm leading-5" role="status">
            <span className="font-semibold">{lote.planilha}</span>
            <span className="text-muted-foreground tabular-nums">
              {" · "}{lote.pessoas.length} {lote.pessoas.length === 1 ? "pessoa" : "pessoas"}
              {lote.fotos.size > 0 && ` · ${lote.fotos.size} ${lote.fotos.size === 1 ? "foto" : "fotos"}`}
              {lote.problemas > 0 && ` · ${lote.problemas} para corrigir`}
              {lote.feitas > 0 && ` · ${lote.feitas} publicadas`}
            </span>
          </p>
          <ul className="max-h-96 divide-y divide-border/70 overflow-y-auto rounded-lg border border-border/70">
            {lote.pessoas.map((pessoa, i) => {
              const { situacao } = pessoa;
              const motivo = situacao.tipo === "problema" || situacao.tipo === "falhou" ? situacao.motivo : null;
              return (
                <li key={`${pessoa.linha}-${pessoa.email}`}>
                  <button type="button" onClick={() => { setSelecionada(i); aoVer(pessoa); }} aria-current={selecionada === i || undefined}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted aria-[current]:bg-accent/60">
                    <Miniatura pessoa={pessoa} />
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-sm leading-5 font-medium">{pessoa.nome || `Linha ${pessoa.linha}`}</span>
                      <span className="truncate text-xs leading-4 text-muted-foreground">{pessoa.email}</span>
                      {motivo && <span className="text-xs leading-4 text-destructive">Linha {pessoa.linha}: {motivo}</span>}
                    </span>
                    <span className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] leading-4 font-medium",
                      situacao.tipo === "publicada" ? "bg-accent text-accent-foreground"
                        : motivo ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground",
                    )}>
                      {situacao.tipo === "publicando" && <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                      {situacao.tipo === "publicada" && <Check className="size-3" aria-hidden="true" />}
                      {motivo && <AlertCircle className="size-3" aria-hidden="true" />}
                      {rotuloDaSituacao[situacao.tipo]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {lote.publicadas.length > 0 && !lote.publicando && (
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => aoBaixar(lote.publicadas)}>
              <Download aria-hidden="true" />Baixar estas {lote.publicadas.length} (.zip)
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
