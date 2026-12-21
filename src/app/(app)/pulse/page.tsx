"use client";

import { useCallback, useRef, useState } from "react";
import { Inbox, LayoutGrid, RefreshCw, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Configuracao } from "./configuracao";
import { ler, useConsulta, type AcaoPulse, type BasePulse, type SalvarPulse } from "./dados";
import { Fila } from "./fila";
import { Indicadores, type AtalhoFila } from "./indicadores";

const abas = [
  { id: "geral", nome: "Visão geral", curto: "Visão geral", icone: LayoutGrid },
  { id: "fila", nome: "Atendimento", curto: "Atendimento", icone: Inbox },
  { id: "configuracao", nome: "Configurar", curto: "Configurar", icone: Settings2 },
] as const;

const avisos: Partial<Record<AcaoPulse, string>> = {
  confirmar: "Item confirmado. Veja em Em aberto.",
  resolver: "Item resolvido. Veja no Histórico.",
  descartar: "Item descartado. Veja no Histórico.",
  salvar: "Ajustes salvos.",
};

export default function Pulse() {
  const [db] = useState(criarClienteNavegador);
  const [aba, setAba] = useState<(typeof abas)[number]["id"]>("geral");
  const [atalho, setAtalho] = useState<AtalhoFila>();
  const [clienteVisao, setClienteVisao] = useState("");
  const [revisao, setRevisao] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const envio = useRef(false);
  const abaFila = useRef<HTMLButtonElement>(null);
  const abaConfiguracao = useRef<HTMLButtonElement>(null);
  const [feedback, setFeedback] = useState<{ erro?: string; aviso?: string }>({});

  const carregar = useCallback(async (signal: AbortSignal): Promise<BasePulse> => {
    const [clientes, grupos] = await Promise.all([
      ler(db.from("clientes").select("id,nome").is("excluido_em", null).order("nome").abortSignal(signal)),
      ler(db.from("pulse_grupos").select("id,cliente_id,nome,ativo,sla_minutos").order("nome").abortSignal(signal)),
    ]);
    return { clientes, grupos };
  }, [db]);

  const { dados: base, carregando, erro } = useConsulta(carregar, revisao);
  const atualizar = () => setRevisao((valor) => valor + 1);
  function abrirFila(filtros?: AtalhoFila) {
    setAtalho(filtros);
    setAba("fila");
    if (filtros) requestAnimationFrame(() => abaFila.current?.focus());
  }

  function abrirConfiguracao() {
    setAba("configuracao");
    requestAnimationFrame(() => abaConfiguracao.current?.focus());
  }

  const salvar: SalvarPulse = async (acao, dados) => {
    if (envio.current) return false;
    envio.current = true;
    setSalvando(true);
    setFeedback({});
    try {
      const { error } = await db.rpc("pulse_revisar", { acao, dados });
      if (error) throw error;
      setFeedback({ aviso: avisos[acao] ?? "Alteração registrada." });
      atualizar();
      return true;
    } catch {
      setFeedback({ erro: "Não foi possível salvar. Atualize os dados e confira os campos antes de tentar novamente." });
      return false;
    } finally {
      envio.current = false;
      setSalvando(false);
    }
  };

  return (
    <section aria-labelledby="pulse-titulo" className="min-w-0 space-y-5">
      <header>
        <h1 id="pulse-titulo" className="text-[26px] font-bold tracking-tight">Vetor Pulse</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Acompanhe pedidos, prazos e respostas nos grupos de WhatsApp dos clientes.
        </p>
      </header>

      <nav aria-label="Seções do Vetor Pulse" className="flex flex-wrap items-center gap-1 border-b sm:gap-x-5">
        {abas.map(({ id, nome, curto, icone: Icone }) => (
          <button
            key={id}
            type="button"
            aria-label={nome}
            ref={id === "fila" ? abaFila : id === "configuracao" ? abaConfiguracao : undefined}
            aria-current={aba === id ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-1 border-b-2 px-1 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:gap-2",
              aba === id ? "border-primary text-primary-strong" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              if (aba === id) return;
              setFeedback({});
              if (id === "fila") abrirFila();
              else setAba(id);
            }}
          >
            <Icone className={cn("size-4 max-[375px]:hidden", id === "configuracao" && "max-sm:hidden")} aria-hidden />
            <span className="sm:hidden">{curto}</span>
            <span className="hidden sm:inline">{nome}</span>
          </button>
        ))}
        <Button type="button" variant="ghost" size="sm" aria-label="Atualizar" disabled={carregando || salvando}
          className="ml-auto max-sm:size-9 max-sm:p-0"
          onClick={() => { setFeedback({}); atualizar(); }}>
          <RefreshCw className={cn(carregando && "motion-safe:animate-spin")} aria-hidden />
          <span className="hidden sm:inline">Atualizar</span>
        </Button>
      </nav>

      {feedback.erro && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{feedback.erro}</p>}
      <div role="status" className={cn("text-sm text-primary-strong", !feedback.aviso && "sr-only")}>
        {salvando ? "Salvando…" : feedback.aviso}
      </div>
      {erro && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">Falha ao carregar os dados do Pulse. Use Atualizar para tentar novamente.</p>}
      {!base && carregando && <p role="status" className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Carregando Vetor Pulse…</p>}

      {base && aba === "geral" && <Indicadores db={db} base={base} revisao={revisao} abrirFila={abrirFila}
        abrirConfiguracao={abrirConfiguracao} clienteSelecionado={clienteVisao} selecionarCliente={setClienteVisao} />}
      {base && aba === "fila" && (
        <Fila key={atalho ? `${atalho.filtro}:${atalho.clienteId}:${atalho.grupoId}` : "geral"}
          db={db} base={base} revisao={revisao} salvando={salvando} salvar={salvar} erroAoSalvar={feedback.erro}
          clienteInicial={atalho?.clienteId} grupoInicial={atalho?.grupoId} filtroInicial={atalho?.filtro} />
      )}
      {base && aba === "configuracao" && <Configuracao db={db} base={base} revisao={revisao} salvando={salvando} salvar={salvar} />}
    </section>
  );
}
