/* eslint-disable @next/next/no-img-element -- links assinados do Storage; o otimizador do Next não se aplica */
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, MapPin, MapPinOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LIMITE_FOTO_DESPESA, ROTULO_CATEGORIA_DESPESA } from "@/lib/diarias";
import { extrairGps, linkDoMapa, type Coordenadas } from "@/lib/exif-gps";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { editarDespesa, lancarDespesa, prepararUploadDespesa } from "./actions";

const seletor = "h-9 rounded-md border border-input bg-card px-2 text-sm";

export type DespesaParaEditar = {
  id: string;
  categoria: keyof typeof ROTULO_CATEGORIA_DESPESA;
  descricao: string;
  valor: number | string;
  comprovante: string | null;
  painel_antes: string | null;
  painel_depois: string | null;
  foto_adicional: string | null;
  latitude: number | null;
  longitude: number | null;
};

type Campo =
  "comprovante" | "painel_antes" | "painel_depois" | "foto_adicional";

/** Foto de um campo: a que já está salva (caminho) ou a nova escolhida (arquivo, ainda não enviada). */
type Foto = {
  caminho: string | null;
  arquivo: File | null;
  previa: string | null;
  gps: Coordenadas | null;
};
const SEM_FOTO: Foto = {
  caminho: null,
  arquivo: null,
  previa: null,
  gps: null,
};

const ROTULO_CAMPO: Record<Campo, string> = {
  comprovante: "Nota ou comprovante",
  painel_antes: "Painel do carro, antes",
  painel_depois: "Painel do carro, depois",
  foto_adicional: "Foto adicional",
};

function SeletorFoto({
  rotulo,
  foto,
  urlSalva,
  comLocalizacao,
  aoEscolher,
  aoRemover,
  desabilitado,
}: {
  rotulo: string;
  foto: Foto;
  urlSalva: string | null;
  comLocalizacao: boolean;
  aoEscolher: (arquivo: File) => void;
  aoRemover: () => void;
  desabilitado: boolean;
}) {
  const galeria = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const imagem = foto.previa ?? (foto.caminho ? urlSalva : null);
  const tem = Boolean(foto.arquivo || foto.caminho);

  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (arquivo) aoEscolher(arquivo);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">
        {rotulo}
      </span>
      {tem ? (
        <div className="flex flex-wrap items-center gap-3">
          {imagem ? (
            <a href={imagem} target="_blank" rel="noreferrer">
              <img
                src={imagem}
                alt={rotulo}
                className="h-12 w-16 rounded border object-cover"
              />
            </a>
          ) : (
            <span className="text-xs text-muted-foreground">Foto salva</span>
          )}
          {comLocalizacao &&
            (foto.gps ? (
              <a
                href={linkDoMapa(foto.gps)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-green-700 underline"
              >
                <MapPin className="size-3.5" /> {foto.gps.latitude},{" "}
                {foto.gps.longitude}
              </a>
            ) : (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPinOff className="size-3.5" /> Sem localização na foto
              </span>
            ))}
          <button
            type="button"
            onClick={aoRemover}
            disabled={desabilitado}
            className="rounded p-1 text-muted-foreground hover:text-destructive"
            aria-label={`Remover: ${rotulo}`}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={desabilitado}
            onClick={() => galeria.current?.click()}
          >
            <ImagePlus className="size-4" /> Galeria
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={desabilitado}
            onClick={() => camera.current?.click()}
          >
            <Camera className="size-4" /> Tirar foto
          </Button>
        </div>
      )}
      <input
        ref={galeria}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={escolher}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={escolher}
      />
    </div>
  );
}

/**
 * Despesa de uma diária (nova ou editada): categoria, descrição, valor, nota e, em deslocamento,
 * fotos do painel do carro e foto adicional. A localização vem dos dados da foto do painel.
 * Envio em dois passos: as fotos vão direto do navegador ao Storage; depois o servidor grava a despesa.
 */
export function FormularioDespesa({
  diariaId,
  despesa,
  urls,
  aoConcluir,
}: {
  diariaId: string;
  despesa?: DespesaParaEditar;
  urls?: Record<string, string>;
  aoConcluir?: () => void;
}) {
  const router = useRouter();
  const previas = useRef<string[]>([]);
  const [categoria, setCategoria] = useState<string>(
    despesa?.categoria ?? "deslocamento",
  );
  const [descricao, setDescricao] = useState(despesa?.descricao ?? "");
  const [valor, setValor] = useState(
    despesa ? String(despesa.valor).replace(".", ",") : "",
  );
  const gpsSalvo =
    despesa?.latitude != null && despesa?.longitude != null
      ? { latitude: despesa.latitude, longitude: despesa.longitude }
      : null;
  const [fotos, setFotos] = useState<Record<Campo, Foto>>({
    comprovante: { ...SEM_FOTO, caminho: despesa?.comprovante ?? null },
    painel_antes: {
      ...SEM_FOTO,
      caminho: despesa?.painel_antes ?? null,
      gps: despesa?.painel_antes ? gpsSalvo : null,
    },
    painel_depois: {
      ...SEM_FOTO,
      caminho: despesa?.painel_depois ?? null,
      gps: !despesa?.painel_antes && despesa?.painel_depois ? gpsSalvo : null,
    },
    foto_adicional: { ...SEM_FOTO, caminho: despesa?.foto_adicional ?? null },
  });
  const [status, setStatus] = useState<{
    tipo: "erro" | "andamento";
    texto: string;
  } | null>(null);
  const enviando = status?.tipo === "andamento";
  const deslocamento = categoria === "deslocamento";

  useEffect(
    () => () => {
      for (const u of previas.current) URL.revokeObjectURL(u);
    },
    [],
  );

  async function escolher(campo: Campo, arquivo: File) {
    if (!arquivo.type.startsWith("image/")) {
      setStatus({
        tipo: "erro",
        texto: `${arquivo.name}: escolha uma imagem.`,
      });
      return;
    }
    if (arquivo.size > LIMITE_FOTO_DESPESA) {
      setStatus({ tipo: "erro", texto: `${arquivo.name}: maior que 15 MB.` });
      return;
    }
    const gps =
      campo === "painel_antes" || campo === "painel_depois"
        ? await extrairGps(arquivo)
        : null;
    const previa = URL.createObjectURL(arquivo);
    previas.current.push(previa);
    setFotos((f) => ({
      ...f,
      [campo]: { caminho: null, arquivo, previa, gps },
    }));
    setStatus(null);
  }

  function remover(campo: Campo) {
    setFotos((f) => ({ ...f, [campo]: SEM_FOTO }));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ tipo: "andamento", texto: "Enviando…" });
    const campos: Campo[] = deslocamento
      ? ["comprovante", "painel_antes", "painel_depois", "foto_adicional"]
      : ["comprovante"];
    const caminhos: Record<Campo, string | null> = {
      comprovante: null,
      painel_antes: null,
      painel_depois: null,
      foto_adicional: null,
    };
    for (const campo of campos) {
      const f = fotos[campo];
      if (f.arquivo) {
        setStatus({
          tipo: "andamento",
          texto: `Enviando ${ROTULO_CAMPO[campo].toLowerCase()}…`,
        });
        const reserva = await prepararUploadDespesa(diariaId, f.arquivo.name);
        if (reserva.erro || !reserva.caminho || !reserva.token) {
          setStatus({
            tipo: "erro",
            texto: reserva.erro ?? "Não foi possível enviar a foto.",
          });
          return;
        }
        const { error } = await criarClienteNavegador()
          .storage.from("arquivos")
          .uploadToSignedUrl(reserva.caminho, reserva.token, f.arquivo, {
            contentType: f.arquivo.type || undefined,
          });
        if (error) {
          setStatus({
            tipo: "erro",
            texto: `Falha ao enviar ${f.arquivo.name}. Tente de novo.`,
          });
          return;
        }
        caminhos[campo] = reserva.caminho;
      } else {
        caminhos[campo] = f.caminho;
      }
    }
    const gps = deslocamento
      ? ((caminhos.painel_antes ? fotos.painel_antes.gps : null) ??
        (caminhos.painel_depois ? fotos.painel_depois.gps : null))
      : null;
    const dados = {
      categoria,
      descricao,
      valor,
      ...caminhos,
      latitude: gps?.latitude ?? null,
      longitude: gps?.longitude ?? null,
    };
    setStatus({ tipo: "andamento", texto: "Salvando…" });
    const r = despesa
      ? await editarDespesa({ id: despesa.id, ...dados })
      : await lancarDespesa({ diaria: diariaId, ...dados });
    if (r.erro) {
      setStatus({ tipo: "erro", texto: r.erro });
      return;
    }
    setStatus(null);
    if (!despesa) {
      setDescricao("");
      setValor("");
      setFotos({
        comprovante: SEM_FOTO,
        painel_antes: SEM_FOTO,
        painel_depois: SEM_FOTO,
        foto_adicional: SEM_FOTO,
      });
    }
    router.refresh();
    aoConcluir?.();
  }

  const seletorDe = (campo: Campo, comLocalizacao = false) => (
    <SeletorFoto
      key={campo}
      rotulo={ROTULO_CAMPO[campo]}
      foto={fotos[campo]}
      urlSalva={
        fotos[campo].caminho ? (urls?.[fotos[campo].caminho!] ?? null) : null
      }
      comLocalizacao={comLocalizacao}
      aoEscolher={(a) => void escolher(campo, a)}
      aoRemover={() => remover(campo)}
      desabilitado={enviando}
    />
  );

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          className={seletor}
          aria-label="Categoria"
          disabled={enviando}
        >
          {Object.entries(ROTULO_CATEGORIA_DESPESA).map(([v, r]) => (
            <option key={v} value={v}>
              {r}
            </option>
          ))}
        </select>
        <Input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={200}
          required
          className="min-w-40 flex-1"
          placeholder="Descrição"
          aria-label="Descrição da despesa"
          disabled={enviando}
        />
        <Input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          inputMode="decimal"
          required
          className="w-28"
          placeholder="Valor"
          aria-label="Valor"
          disabled={enviando}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {seletorDe("comprovante")}
        {deslocamento && (
          <>
            {seletorDe("painel_antes", true)}
            {seletorDe("painel_depois", true)}
            {seletorDe("foto_adicional")}
          </>
        )}
      </div>
      {status && (
        <p
          role={status.tipo === "erro" ? "alert" : "status"}
          className={
            status.tipo === "erro"
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {status.texto}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={enviando}>
          {enviando
            ? "Salvando…"
            : despesa
              ? "Salvar alterações"
              : "Registrar despesa"}
        </Button>
        {despesa && aoConcluir && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enviando}
            onClick={aoConcluir}
          >
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}
