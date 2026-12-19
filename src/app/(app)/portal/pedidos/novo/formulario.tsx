"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { CircleCheck, Paperclip } from "lucide-react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoAcao } from "@/lib/erros-banco";
import { LIMITE_REFERENCIA } from "@/lib/referencias";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { tamanhoLegivel } from "@/lib/texto";
import type { TipoDoFormato } from "@/lib/tipos-peca";
import { SeletorTipos } from "./seletor-tipos";
import {
  prepararAnexoPortal,
  registrarAnexoPortal,
  solicitarPedido,
} from "../../actions";

const areaDeTexto =
  "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function FormularioPedidoCliente({
  clientes,
  tiposPorCliente,
}: {
  clientes: { id: string; nome: string }[];
  /** Tipos de peça que o contrato ativo de cada empresa cobre. */
  tiposPorCliente: Record<string, TipoDoFormato[]>;
}) {
  const [empresa, setEmpresa] = useState(clientes[0].id);
  const [estado, acao, enviando] = useActionState<EstadoAcao, FormData>(
    solicitarPedido,
    {},
  );

  const [arquivos, setArquivos] = useState<File[]>([]);
  const entrada = useRef<HTMLInputElement>(null);
  const [envio, setEnvio] = useState<{
    andamento: boolean;
    texto: string;
    falhas: string[];
  }>({ andamento: false, texto: "", falhas: [] });
  const iniciou = useRef(false);

  // Depois que o pedido existe, sobe cada arquivo: reserva o caminho, envia ao Storage e registra.
  useEffect(() => {
    if (!estado.ok || !estado.id || !arquivos.length || iniciou.current) return;
    iniciou.current = true;
    const pedidoId = estado.id;
    (async () => {
      const falhas: string[] = [];
      for (const [i, arquivo] of arquivos.entries()) {
        setEnvio({
          andamento: true,
          texto: `Enviando ${arquivo.name} (${i + 1} de ${arquivos.length})…`,
          falhas,
        });
        const reserva = await prepararAnexoPortal(
          pedidoId,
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
        const r = await registrarAnexoPortal({
          pedido: pedidoId,
          caminho: reserva.caminho,
          nome: arquivo.name,
          tamanho: arquivo.size,
          tipo_mime: arquivo.type || null,
        });
        if (r.erro) falhas.push(`${arquivo.name}: ${r.erro}`);
      }
      setEnvio({ andamento: false, texto: "", falhas });
    })();
  }, [estado, arquivos]);

  function escolher(lista: FileList | null) {
    const novos = Array.from(lista ?? []);
    const grandes = novos.filter((f) => f.size > LIMITE_REFERENCIA);
    const ok = novos.filter((f) => f.size <= LIMITE_REFERENCIA);
    setArquivos((atuais) => [...atuais, ...ok].slice(0, 10));
    setAviso(
      grandes.length
        ? `${grandes.map((g) => g.name).join(", ")}: maior que 50 MB, não foi anexado.`
        : null,
    );
    if (entrada.current) entrada.current.value = "";
  }
  const [aviso, setAviso] = useState<string | null>(null);
  const [tituloEnviado, setTituloEnviado] = useState("");

  if (estado.ok) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pedido-recebido"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700"
            >
              <CircleCheck className="size-6" />
            </span>
            <div className="min-w-0">
              <h2
                id="pedido-recebido"
                className="text-lg font-bold tracking-tight"
              >
                Recebemos o seu pedido
              </h2>
              {tituloEnviado && (
                <p className="truncate text-sm text-muted-foreground">
                  {tituloEnviado}
                </p>
              )}
            </div>
          </div>
          <div className="text-sm">
            <p className="mb-1.5 font-medium">O que acontece agora</p>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
              <li>O atendimento da agência analisa o seu pedido.</li>
              <li>
                Você recebe a confirmação com a data de entrega em até 4 horas
                úteis.
              </li>
              <li>
                Acompanhe tudo em <strong>Meus pedidos</strong>. Avisamos por
                notificação a cada novidade.
              </li>
            </ol>
          </div>
          {envio.andamento && (
            <p role="status" className="text-sm text-muted-foreground">
              {envio.texto} Não feche esta página.
            </p>
          )}
          {!envio.andamento && envio.falhas.length > 0 && (
            <Mensagem tipo="erro">
              Alguns arquivos não subiram: {envio.falhas.join(" ")} Mande-os ao
              atendimento por mensagem.
            </Mensagem>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={envio.andamento}
              onClick={() => window.location.reload()}
            >
              Fazer outro pedido
            </Button>
            <Button asChild disabled={envio.andamento}>
              <Link href="/portal/pedidos">Ver meus pedidos</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      action={acao}
      onSubmit={(e) => {
        const t = new FormData(e.currentTarget).get("titulo");
        setTituloEnviado(typeof t === "string" ? t.trim() : "");
      }}
      className="flex max-w-xl flex-col gap-4 rounded-xl border bg-card p-6"
      noValidate
    >
      {clientes.length > 1 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="cliente_id">Para qual empresa?</Label>
          <select
            id="cliente_id"
            name="cliente_id"
            required
            value={empresa}
            onChange={(e) => setEmpresa(e.target.value)}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="cliente_id" value={clientes[0].id} />
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="titulo">Título do pedido</Label>
        <Input
          id="titulo"
          name="titulo"
          required
          maxLength={120}
          placeholder="Ex.: Post para o Dia do Campo"
        />
      </div>
      <SeletorTipos key={empresa} doContrato={tiposPorCliente[empresa] ?? []} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="briefing">O que você precisa?</Label>
        <textarea
          id="briefing"
          name="briefing"
          required
          maxLength={4000}
          className={areaDeTexto}
          placeholder="Descreva o que quer, para onde vai (Instagram, folder, etc.) e qualquer detalhe importante."
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="objetivo">Objetivo (opcional)</Label>
        <Input
          id="objetivo"
          name="objetivo"
          maxLength={1000}
          placeholder="Ex.: aumentar as visitas ao estande"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="prazo">Prazo sugerido (opcional)</Label>
        <Input id="prazo" name="prazo" type="date" className="w-48" />
        <p className="text-xs text-muted-foreground">
          É uma sugestão. A agência confirma ou propõe outra data, explicando o
          motivo.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="links">Links de referência (opcional)</Label>
        <textarea
          id="links"
          name="links"
          maxLength={4000}
          className={`${areaDeTexto} min-h-20`}
          placeholder="Um link por linha: posts, vídeos, pastas com fotos…"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="arquivos">Arquivos de referência (opcional)</Label>
        <input
          ref={entrada}
          id="arquivos"
          type="file"
          multiple
          className="sr-only"
          onChange={(e) => escolher(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => entrada.current?.click()}
        >
          <Paperclip /> Anexar arquivos
        </Button>
        <p className="text-xs text-muted-foreground">
          Fotos, logos, textos, PDFs… até 10 arquivos de 50 MB cada.
        </p>
        {arquivos.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm">
            {arquivos.map((a, i) => (
              <li
                key={`${a.name}-${i}`}
                className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-1.5"
              >
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="text-xs text-muted-foreground">
                  {tamanhoLegivel(a.size)}
                </span>
                <button
                  type="button"
                  className="text-xs text-destructive hover:underline"
                  onClick={() =>
                    setArquivos((l) => l.filter((_, j) => j !== i))
                  }
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
        {aviso && <p className="text-xs text-destructive">{aviso}</p>}
      </div>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Button type="submit" disabled={enviando} className="w-fit">
        {enviando ? "Enviando…" : "Enviar pedido"}
      </Button>
    </form>
  );
}
