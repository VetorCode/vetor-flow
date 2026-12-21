import { useCallback } from "react";
import {
  ArrowRight, ChevronDown, CircleAlert, MessagesSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { campo, dataHora, ler, papeis, useConsulta, type BancoPulse, type BasePulse, type Grupo } from "./dados";
import type { FiltroFila } from "./fila";

type Indicador = {
  id: string;
  abertos: number;
  vencidos: number;
  fora_sla: number;
  aberto_desde: string | null;
  primeira_resposta_min: number | null;
  resolucao_min: number | null;
  ultimo_cliente: string | null;
  ultima_vetor: string | null;
  mudancas_escopo: number;
  participacao: Partial<Record<keyof typeof papeis, number>> | null;
};

export type AtalhoFila = { filtro: FiltroFila; clienteId?: string; grupoId?: string };

const pressao = "motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:[&:active:not(:focus-visible)]:scale-[0.98]";
const tituloSecao = "text-lg leading-[1.25] font-semibold tracking-[-0.01em]";

function duracao(minutos: number | null | undefined) {
  if (minutos == null) return "—";
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas ? `${horas} h${resto ? ` ${resto} min` : ""}` : `${minutos} min`;
}

export function Indicadores({ db, base, revisao, abrirFila, clienteSelecionado, selecionarCliente }: {
  db: BancoPulse;
  base: BasePulse;
  revisao: number;
  abrirFila: (atalho: AtalhoFila) => void;
  clienteSelecionado: string;
  selecionarCliente: (id: string) => void;
}) {
  const carregar = useCallback((signal: AbortSignal) => ler(db.from("pulse_indicadores")
    .select("id,abertos,vencidos,fora_sla,aberto_desde,primeira_resposta_min,resolucao_min,ultimo_cliente,ultima_vetor,mudancas_escopo,participacao")
    .order("id").abortSignal(signal)) as Promise<Indicador[]>, [db]);
  const { dados, erro, carregando } = useConsulta(carregar, revisao);

  const indicadores = new Map(dados?.map((item) => [item.id, item]));
  const clientes = new Map(base.clientes.map((item) => [item.id, item.nome]));
  const clientesComGrupo = new Set(base.grupos.map((grupo) => grupo.cliente_id));
  const cliente = clientesComGrupo.has(clienteSelecionado) ? clienteSelecionado : "";
  const grupos = base.grupos
    .filter((grupo) => !cliente || cliente === grupo.cliente_id)
    .map((grupo) => ({ grupo, indicador: indicadores.get(grupo.id) }))
    .sort((a, b) =>
      (b.indicador?.vencidos ?? 0) - (a.indicador?.vencidos ?? 0)
      || Number(b.grupo.ativo) - Number(a.grupo.ativo)
      || (b.indicador?.abertos ?? 0) - (a.indicador?.abertos ?? 0)
      || a.grupo.nome.localeCompare(b.grupo.nome, "pt-BR"),
    );

  const completos = grupos.every(({ indicador }) => indicador !== undefined);
  const total = (chave: "abertos" | "fora_sla") =>
    completos ? grupos.reduce((soma, item) => soma + (item.indicador?.[chave] ?? 0), 0) : undefined;
  const abertos = total("abertos");
  const gruposAtivos = grupos.filter(({ grupo }) => grupo.ativo);
  const slaMedio = gruposAtivos.length
    ? Math.round(gruposAtivos.reduce((soma, { grupo }) => soma + grupo.sla_minutos, 0) / gruposAtivos.length)
    : undefined;
  const carregamentoInicial = !dados && carregando;

  if (!base.grupos.length) {
    return (
      <div className="rounded-2xl border border-dashed bg-card px-5 py-14 text-center">
        <span className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-primary/10 text-primary-strong"><MessagesSquare className="size-5" aria-hidden /></span>
        <h2 className={tituloSecao}>Aguardando a primeira mensagem</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Os grupos aparecem automaticamente quando o Pulse recebe a primeira mensagem. Esta tela atualiza a cada 30 segundos.</p>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-6">
      {erro && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">Não foi possível atualizar os indicadores. Tente novamente pelo botão Atualizar.</p>}
      {carregamentoInicial && <p role="status" className="sr-only">Carregando indicadores</p>}
      <section aria-labelledby="pulse-resumo-titulo" className="grid min-w-0 gap-3">
        <div className="grid grid-cols-[1fr_minmax(0,60%)] items-end gap-3 sm:grid-cols-[1fr_14rem]">
          <h2 id="pulse-resumo-titulo" className={tituloSecao}>Resumo</h2>
          <select aria-label="Filtrar indicadores por cliente" className={cn(campo, "h-9 truncate")} value={cliente} onChange={(e) => selecionarCliente(e.target.value)}>
            <option value="">Todos os clientes</option>
            {base.clientes.filter((item) => clientesComGrupo.has(item.id)).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
          </select>
        </div>
        <div aria-busy={carregando} className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/75 bg-border/75 shadow-xs lg:grid-cols-[1.25fr_1fr_1fr_1fr]">
          <Resumo titulo="Meta média" valor={slaMedio} unidade="min" principal
            descricao="Média das metas de primeira resposta dos grupos ativos neste filtro." />
          <Resumo titulo="Pedidos abertos" valor={abertos} carregando={carregamentoInicial}
            acao={abertos ? () => abrirFila({ filtro: "aberto", clienteId: cliente }) : undefined} />
          <Resumo titulo="Fora da meta de resposta" valor={total("fora_sla")} carregando={carregamentoInicial} />
          <Resumo titulo="Grupos ativos" valor={gruposAtivos.length} />
        </div>
      </section>
      <section aria-labelledby="pulse-grupos-titulo" className="grid min-w-0 gap-3">
        <h2 id="pulse-grupos-titulo" className={tituloSecao}>Grupos monitorados</h2>
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {grupos.map(({ grupo, indicador }) => (
            <li key={grupo.id} className="min-w-0">
              <CartaoGrupo grupo={grupo} cliente={grupo.cliente_id ? clientes.get(grupo.cliente_id) ?? "Cliente" : "Detectado automaticamente"}
                indicador={indicador} carregando={carregamentoInicial} abrirFila={abrirFila} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Resumo({ titulo, valor, unidade, descricao, principal, acao, carregando }: {
  titulo: string;
  valor?: number;
  unidade?: string;
  descricao?: string;
  principal?: boolean;
  acao?: () => void;
  carregando?: boolean;
}) {
  const classe = cn(
    "flex min-w-0 flex-col items-stretch bg-card p-4 text-left sm:p-5",
    principal && "bg-primary/5",
  );
  const conteudo = (
    <>
      <span className="flex min-h-8 items-start justify-between gap-2 sm:min-h-4">
        <span className="text-xs leading-tight font-medium tracking-[0.01em] text-muted-foreground" title={descricao}>
          {titulo}{descricao && <span className="sr-only">. {descricao}</span>}
        </span>
        {acao && <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      </span>
      <span className={cn(
        "mt-auto block pt-2 text-[32px] leading-none font-semibold tracking-[-0.03em] tabular-nums",
        principal && "text-primary-strong",
      )}>
        {carregando ? <NumeroCarregando /> : valor ?? "—"}
        {valor !== undefined && unidade && <span className="ml-1 text-sm font-medium tracking-normal text-muted-foreground">{unidade}</span>}
      </span>
    </>
  );
  return acao ? (
    <button type="button" onClick={acao} className={cn(classe, "outline-none hover:brightness-[0.98] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")}>{conteudo}</button>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}

function CartaoGrupo({ grupo, cliente, indicador, carregando, abrirFila }: {
  grupo: Grupo;
  cliente: string;
  indicador?: Indicador;
  carregando: boolean;
  abrirFila: (atalho: AtalhoFila) => void;
}) {
  const temVencidos = (indicador?.vencidos ?? 0) > 0;
  const aguardando = indicador?.participacao === null;
  const proporcaoVencida = indicador?.abertos ? indicador.vencidos / indicador.abertos : 0;
  return (
    <article aria-labelledby={`grupo-titulo-${grupo.id}`} className={cn("min-w-0 rounded-xl border border-border/75 bg-card p-4 shadow-xs sm:p-5", temVencidos && "border-destructive/25")}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 id={`grupo-titulo-${grupo.id}`} className="wrap-break-word text-base leading-tight font-semibold tracking-tight sm:text-[18px]">{grupo.nome}</h3>
          <p className="mt-1 wrap-break-word text-xs leading-tight text-muted-foreground">{cliente}</p>
        </div>
        {(!grupo.ativo || aguardando) && (
          <span className="rounded-full bg-muted px-2 py-1 text-xs leading-tight font-medium text-muted-foreground">{!grupo.ativo ? "Pausado" : "Sem mensagens"}</span>
        )}
      </div>
      {grupo.ativo && indicador?.aberto_desde && (
        <p className="mt-3 text-xs font-medium text-primary-strong">
          Aguardando resposta desde {dataHora(indicador.aberto_desde)}
        </p>
      )}
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Metrica titulo="Abertos" valor={indicador?.abertos} carregando={carregando} />
        <Metrica titulo="Vencidos" valor={indicador?.vencidos} carregando={carregando} alerta={temVencidos} />
        <Metrica titulo="1ª resposta média" carregando={carregando}
          valor={indicador?.primeira_resposta_min == null ? undefined : duracao(indicador.primeira_resposta_min)}
          semValor={indicador ? "Sem média" : undefined} />
      </dl>
      <div aria-hidden className={cn("mt-3 h-1 overflow-hidden rounded-sm bg-primary/20", !indicador?.abertos && "bg-muted")}>
        {temVencidos && <div className="h-full bg-destructive" style={{ width: `${proporcaoVencida * 100}%` }} />}
      </div>

      <div className="relative mt-4 min-h-11 border-t border-border/75">
        {indicador && (
          <details className="group pt-2">
            <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />Detalhes
            </summary>
            <dl className="mt-3 grid grid-cols-2 gap-4 rounded-md bg-muted/55 p-3 text-xs">
              {[
                ["Meta de resposta", duracao(grupo.sla_minutos)],
                ["Fora da meta de resposta", indicador.fora_sla],
                ["Resolução média", duracao(indicador.resolucao_min)],
                ["Última mensagem do cliente", indicador.ultimo_cliente ? dataHora(indicador.ultimo_cliente) : "—"],
                ["Última mensagem da equipe", indicador.ultima_vetor ? dataHora(indicador.ultima_vetor) : "—"],
                ["Mudanças de escopo", indicador.mudancas_escopo],
              ].map(([nome, valor]) => <div key={nome}><dt className="text-muted-foreground">{nome}</dt><dd className="mt-1 font-medium tabular-nums">{valor}</dd></div>)}
              {indicador.participacao && (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Mensagens por papel</dt>
                  <dd className="mt-1 leading-relaxed">{Object.entries(papeis).map(([chave, nome]) => `${nome} ${indicador.participacao?.[chave as keyof typeof papeis] ?? 0}`).join(" · ")}</dd>
                </div>
              )}
            </dl>
          </details>
        )}
        <Button type="button" size="sm" variant="ghost"
          className={cn("absolute top-2 right-0", pressao, temVencidos ? "text-destructive hover:text-destructive" : "text-primary-strong")}
          onClick={() => abrirFila({ filtro: temVencidos ? "vencido" : "pendente", clienteId: grupo.cliente_id ?? undefined, grupoId: grupo.id })}>
          {temVencidos ? "Ver vencidos" : "Atendimento"}<ArrowRight aria-hidden />
        </Button>
      </div>
    </article>
  );
}

function Metrica({ titulo, valor, alerta, carregando, semValor }: {
  titulo: string;
  valor?: number | string;
  alerta?: boolean;
  carregando: boolean;
  semValor?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end gap-1">
      <dt className="text-xs leading-tight text-muted-foreground">{titulo}</dt>
      <dd className={cn("wrap-break-word text-[24px] leading-none font-semibold tracking-tight tabular-nums sm:text-[28px]", alerta && "flex items-center gap-1 text-destructive")}>
        {carregando ? <NumeroCarregando /> : valor ?? (
          semValor ? <span className="text-xs leading-tight font-medium tracking-normal text-muted-foreground">{semValor}</span> : "—"
        )}
        {alerta && <CircleAlert className="size-4 shrink-0" aria-hidden />}
      </dd>
    </div>
  );
}

function NumeroCarregando() {
  return (
    <span aria-hidden className="relative inline-block">
      <span className="invisible">—</span>
      <span className="absolute inset-x-0 bottom-[0.15em] h-[0.6em] rounded-sm bg-muted" />
    </span>
  );
}
