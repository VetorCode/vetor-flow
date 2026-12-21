import { useCallback, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, CircleAlert, Inbox, MessageSquareText } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  campo, dataHora, estados, ler, rotulo, tipos, useConsulta,
  type AcaoPulse, type BancoPulse, type BasePulse, type Pessoa, type SalvarPulse,
} from "./dados";

type Evento = {
  id: string;
  cliente_id: string | null;
  mensagem_id: string;
  tipo: keyof typeof tipos;
  estado: keyof typeof estados;
  resumo: string;
  evidencia: string;
  prazo: string | null;
  responsavel_id: string | null;
  versao: number;
  origem: { grupo_id: string; enviada_em: string };
};

type Origem = { texto: string; participante: { nome: string } | null };
export type FiltroFila = "pendente" | "confirmado" | "aberto" | "vencido" | "resolvido" | "descartado";
const visoes = [
  { id: "pendente", nome: "A revisar" },
  { id: "confirmado", nome: "Em aberto" },
  { id: "vencido", nome: "Vencidos" },
  { id: "resolvido", nome: "Histórico" },
] as const;
const vazios: Record<FiltroFila, string> = {
  pendente: "Tudo revisado neste recorte",
  confirmado: "Nenhum item em aberto",
  aberto: "Nenhum pedido em aberto",
  vencido: "Nenhum pedido vencido",
  resolvido: "Nenhum item resolvido",
  descartado: "Nenhum item descartado",
};
const porPagina = 25;
const painelLadoALado = "(min-width: 80rem)";
const campoCompacto = cn(campo, "h-9");
const tituloSecao = "text-lg leading-[1.25] font-semibold tracking-[-0.01em]";

function observarLargura(notificar: () => void) {
  const largura = window.matchMedia(painelLadoALado);
  largura.addEventListener("change", notificar);
  return () => largura.removeEventListener("change", notificar);
}

function prazoVencido(evento: Evento, agora: number) {
  return evento.tipo === "pedido" && evento.estado === "confirmado" && !!evento.prazo && Date.parse(evento.prazo) < agora;
}

export function Fila({
  db, base, revisao, salvando, salvar, erroAoSalvar,
  clienteInicial = "", grupoInicial = "", filtroInicial = "pendente",
}: {
  db: BancoPulse;
  base: BasePulse;
  revisao: number;
  salvando: boolean;
  salvar: SalvarPulse;
  erroAoSalvar?: string;
  clienteInicial?: string;
  grupoInicial?: string;
  filtroInicial?: FiltroFila;
}) {
  const ladoALado = useSyncExternalStore(
    observarLargura,
    () => window.matchMedia(painelLadoALado).matches,
    () => false,
  );
  const [cliente, setCliente] = useState(clienteInicial);
  const [grupo, setGrupo] = useState(grupoInicial);
  const [filtro, setFiltro] = useState(filtroInicial);
  const [pagina, setPagina] = useState(0);
  const [selecionado, setSelecionado] = useState<string>();
  const tituloFila = useRef<HTMLHeadingElement>(null);
  const tituloDetalhe = useRef<HTMLHeadingElement>(null);
  const linhaAberta = useRef<HTMLButtonElement>(null);
  const gruposVisiveis = base.grupos.filter((item) => !cliente || item.cliente_id === cliente);
  const historico = filtro === "resolvido" || filtro === "descartado";
  const visao = historico ? "resolvido" : filtro === "aberto" ? "confirmado" : filtro;

  const carregar = useCallback(async (signal: AbortSignal) => {
    const agora = new Date();
    const apenasPedidos = filtro === "aberto" || filtro === "vencido";
    let consulta = db.from("pulse_eventos")
      .select("id,cliente_id,mensagem_id,tipo,estado,resumo,evidencia,prazo,responsavel_id,versao,origem:pulse_mensagens!inner(grupo_id,enviada_em)", { count: "exact" })
      .eq("estado", apenasPedidos ? "confirmado" : filtro);

    if (cliente) consulta = consulta.eq("cliente_id", cliente);
    if (grupo) consulta = consulta.eq("origem.grupo_id", grupo);
    if (apenasPedidos) consulta = consulta.eq("tipo", "pedido");
    if (filtro === "vencido") consulta = consulta.lt("prazo", agora.toISOString());
    if (filtro !== "descartado" && filtro !== "resolvido") {
      consulta = consulta.order("prazo", { ascending: true, nullsFirst: false });
    }
    const resposta = await consulta.order("criado_em", { ascending: filtro === "pendente" }).order("id")
      .range(pagina * porPagina, (pagina + 1) * porPagina - 1).abortSignal(signal);
    if (resposta.error) throw resposta.error;
    const eventos = resposta.data as unknown as Evento[];
    return { eventos, total: resposta.count, agora: agora.getTime() };
  }, [db, cliente, grupo, filtro, pagina]);

  const carregarEquipe = useCallback((signal: AbortSignal) =>
    ler(db.from("pulse_equipe").select("id,nome").order("nome").abortSignal(signal)) as Promise<Pessoa[]>, [db]);
  const equipe = useConsulta(carregarEquipe, revisao);
  const { dados, erro, carregando } = useConsulta(carregar, revisao);
  const evento = dados?.eventos.find((item) => item.id === selecionado) ?? (ladoALado ? dados?.eventos[0] : undefined);
  const total = dados?.total;
  const temProxima = total == null ? dados?.eventos.length === porPagina : (pagina + 1) * porPagina < total;
  const nomeCliente = (id: string | null) => id ? base.clientes.find((item) => item.id === id)?.nome ?? "Cliente" : "WhatsApp";
  const nomeGrupo = (id: string) => base.grupos.find((item) => item.id === id)?.nome ?? "Grupo";

  function voltarFila(aposSalvar = false) {
    setSelecionado(undefined);
    if (aposSalvar && pagina > 0 && dados?.eventos.length === 1) setPagina(0);
    requestAnimationFrame(() => {
      if (!aposSalvar && linhaAberta.current?.isConnected) linhaAberta.current.focus();
      else tituloFila.current?.focus();
    });
  }

  function irParaPagina(numero: number) {
    setSelecionado(undefined);
    setPagina(numero);
  }

  function filtrar(proximo: FiltroFila) {
    setFiltro(proximo);
    irParaPagina(0);
  }

  const detalhe = evento && dados && (
    <Detalhe key={evento.id} db={db} evento={evento} cliente={nomeCliente(evento.cliente_id)}
      grupo={nomeGrupo(evento.origem.grupo_id)} vencido={prazoVencido(evento, dados.agora)}
      voltar={voltarFila} titulo={tituloDetalhe} revisao={revisao} equipe={equipe}
      salvando={salvando} bloqueado={carregando || erro} salvar={salvar}
      emTelaCheia={!ladoALado} erroAoSalvar={erroAoSalvar} />
  );

  return (
    <section aria-labelledby="pulse-fila" className="grid min-w-0 gap-4">
      <div className="grid gap-3">
        <h2 ref={tituloFila} tabIndex={-1} id="pulse-fila" className={tituloSecao}>Atendimento dos grupos</h2>
        <div className="grid gap-3 rounded-xl border border-border/75 bg-card p-3 shadow-xs sm:p-4 lg:flex lg:items-center lg:justify-between">
          <div role="group" aria-label="Filtrar por situação" className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1 min-[375px]:grid-cols-4 lg:shrink-0">
            {visoes.map(({ id, nome }) => (
              <button type="button" key={id} aria-pressed={visao === id} disabled={salvando}
                onClick={() => { if (visao !== id) filtrar(id); }}
                className={cn("min-h-8 rounded-sm px-2 text-[13px] leading-tight font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:px-3",
                  visao === id ? "bg-card text-primary-strong shadow-xs" : "text-muted-foreground hover:bg-card/60 hover:text-foreground")}>
                {nome}
              </button>
            ))}
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:justify-end">
            <select aria-label="Cliente" className={cn(campoCompacto, "truncate sm:w-48")} value={cliente} disabled={salvando}
              onChange={(e) => { setCliente(e.target.value); setGrupo(""); irParaPagina(0); }}>
              <option value="">Todos os clientes</option>
              {base.clientes.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
            <select aria-label="Grupo" className={cn(campoCompacto, "truncate sm:w-48")} value={grupo} disabled={salvando}
              onChange={(e) => { setGrupo(e.target.value); irParaPagina(0); }}>
              <option value="">Todos os grupos</option>
              {gruposVisiveis.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section aria-labelledby="pulse-itens" className="min-w-0 overflow-hidden rounded-xl border border-border/75 bg-card shadow-xs">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border/75 px-4 py-2">
            <h3 id="pulse-itens" className="text-sm font-semibold">
              {visoes.find(({ id }) => id === visao)?.nome}
              {total != null && <span className="ml-2 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground tabular-nums">{total} {total === 1 ? "item" : "itens"}</span>}
            </h3>
            {filtro === "pendente" && !!total && <span className="text-xs text-muted-foreground">Prazo primeiro</span>}
            {(historico || visao === "confirmado") && (
              <select aria-label={historico ? "Situação no histórico" : "Tipo de item em aberto"}
                className={cn(campo, "h-8 w-auto max-w-full")} value={filtro} disabled={salvando}
                onChange={(e) => filtrar(e.target.value as FiltroFila)}>
                {historico ? (
                  <><option value="resolvido">Resolvidos</option><option value="descartado">Descartados</option></>
                ) : (
                  <><option value="confirmado">Todos os tipos</option><option value="aberto">Somente pedidos</option></>
                )}
              </select>
            )}
          </div>

          <div aria-busy={carregando}>
            {erro && <p role="alert" className="p-4 text-sm text-destructive">Não foi possível carregar os itens. Use Atualizar para tentar novamente.</p>}
            {!dados && carregando && (
              <div role="status" className="divide-y divide-border/75">
                <span className="sr-only">Carregando atendimento…</span>
                {Array.from({ length: 3 }, (_, linha) => (
                  <div key={linha} aria-hidden className="grid min-h-20 content-center gap-2 p-4">
                    <span className="h-4 w-3/5 rounded-sm bg-muted" />
                    <span className="h-3 w-2/5 rounded-sm bg-muted" />
                  </div>
                ))}
              </div>
            )}
            {dados?.eventos.length === 0 && !carregando && !erro && (
              <div className="px-4 py-12 text-center">
                <Inbox className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
              <p className="font-medium">{!base.grupos.length ? "Aguardando grupos" : pagina > 0 ? "Nenhum item nesta página" : vazios[filtro]}</p>
              {!base.grupos.length ? (
                <p className="mt-1 text-sm text-muted-foreground">O Pulse identifica cada grupo na primeira mensagem recebida.</p>
              ) : (cliente || grupo) && <p className="mt-1 text-sm text-muted-foreground">Troque o cliente ou o grupo para ampliar a busca.</p>}
              </div>
            )}
            {!!dados?.eventos.length && (
              <ul className="divide-y divide-border/75">
                {dados.eventos.map((item) => {
                  const ativo = evento?.id === item.id;
                  const vencido = prazoVencido(item, dados.agora);
                  const data = item.prazo ?? item.origem.enviada_em;
                  return (
                    <li key={item.id}>
                      <button type="button" aria-disabled={salvando || undefined} aria-current={ativo ? "true" : undefined}
                        className={cn("grid min-h-20 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-l-2 border-transparent px-4 py-3 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          ativo && "border-l-primary bg-primary/8")}
                        onClick={(e) => {
                          if (salvando) return;
                          linhaAberta.current = e.currentTarget;
                          setSelecionado(item.id);
                          if (ladoALado) requestAnimationFrame(() => tituloDetalhe.current?.focus());
                        }}>
                        <span className="grid min-w-0 gap-1">
                          <span className="line-clamp-2 wrap-break-word text-sm leading-snug font-semibold">{item.resumo}</span>
                          <span className="truncate text-xs text-muted-foreground" title={`${nomeCliente(item.cliente_id)} · ${nomeGrupo(item.origem.grupo_id)}`}>
                            {nomeCliente(item.cliente_id)} · {nomeGrupo(item.origem.grupo_id)}
                          </span>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span className="rounded-sm bg-muted px-2 py-1 leading-none font-medium text-foreground">{tipos[item.tipo]}</span>
                            <span className={cn("tabular-nums", vencido && "font-medium text-destructive")}>
                              {vencido ? "Venceu em " : item.prazo ? "Prazo " : "Recebido "}
                              <time dateTime={data}>{dataHora(data)}</time>
                            </span>
                          </span>
                        </span>
                        <ChevronRight className={cn("size-4 text-muted-foreground", ativo && "text-primary-strong")} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {(pagina > 0 || temProxima) && (
            <div className="flex items-center justify-between gap-2 border-t border-border/75 px-4 py-3">
              <Button size="sm" variant="outline" type="button" disabled={pagina === 0 || carregando || salvando} onClick={() => irParaPagina(pagina - 1)}>Anterior</Button>
              <span className="text-xs text-muted-foreground tabular-nums">Página {pagina + 1}</span>
              <Button size="sm" variant="outline" type="button" disabled={!temProxima || carregando || salvando} onClick={() => irParaPagina(pagina + 1)}>Próxima</Button>
            </div>
          )}
        </section>

        {ladoALado && detalhe}
        {detalhe && !ladoALado && (
          <Dialog.Root open onOpenChange={(aberto) => { if (!aberto && !salvando) voltarFila(); }}>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[70] bg-background" />
              <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={(e) => e.preventDefault()}
                className="fixed inset-0 z-[71] flex min-h-0 flex-col bg-card outline-none">
                {detalhe}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
    </section>
  );
}

function Detalhe({ db, evento, cliente, grupo, vencido, revisao, equipe, salvando, bloqueado, titulo, voltar, salvar, emTelaCheia, erroAoSalvar }: {
  db: BancoPulse;
  evento: Evento;
  cliente: string;
  grupo: string;
  vencido: boolean;
  revisao: number;
  equipe: { dados?: Pessoa[]; carregando: boolean; erro: boolean };
  salvando: boolean;
  bloqueado: boolean;
  titulo: React.RefObject<HTMLHeadingElement | null>;
  voltar: (aposSalvar?: boolean) => void;
  salvar: SalvarPulse;
  emTelaCheia: boolean;
  erroAoSalvar?: string;
}) {
  const editavel = evento.estado === "pendente" || evento.estado === "confirmado";
  const acaoPrincipal = evento.estado === "pendente" ? "confirmar" : "resolver";
  const descartar = useRef<HTMLButtonElement>(null);
  const carregar = useCallback((signal: AbortSignal) =>
    ler(db.from("pulse_mensagens").select("texto,participante:pulse_participantes(nome)")
      .eq("id", evento.mensagem_id).abortSignal(signal).single()) as unknown as Promise<Origem>,
    [db, evento.mensagem_id]);
  const origem = useConsulta(carregar, revisao);
  const responsavel = equipe.dados?.find((item) => item.id === evento.responsavel_id)?.nome;
  const desabilitado = salvando || bloqueado || !equipe.dados || equipe.erro || equipe.carregando;
  const resumo = evento.resumo.trim();
  const evidencia = evento.evidencia.trim();
  const mensagem = origem.dados?.texto.trim();

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (desabilitado || !editavel) return;
    const campos = Object.fromEntries(new FormData(e.currentTarget));
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const acao = (submitter?.value || "salvar") as AcaoPulse;
    const gravou = await salvar(acao, {
      ...campos, id: evento.id, versao: evento.versao,
      prazo: campos.prazo ? new Date(String(campos.prazo)).toISOString() : "",
    });
    if (gravou && acao !== "salvar") voltar(true);
  }

  const prazo = evento.prazo ? new Date(evento.prazo) : undefined;
  const prazoLocal = prazo ? new Date(prazo.getTime() - prazo.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "";

  return (
    <section aria-labelledby={emTelaCheia ? undefined : "pulse-detalhe"}
      className={cn("flex min-h-0 min-w-0 flex-col bg-card",
        emTelaCheia ? "h-full" : "sticky top-4 max-h-[calc(100dvh-2rem)] overflow-hidden rounded-xl border border-border/75 shadow-xs")}>
      <header className="shrink-0 border-b border-border/75 px-4 py-4 sm:px-5">
        {emTelaCheia && (
          <Button type="button" size="sm" variant="ghost" className="-ml-2 mb-2" disabled={salvando} onClick={() => voltar()}>
            <ArrowLeft aria-hidden />Voltar ao atendimento
          </Button>
        )}
        <p className="wrap-break-word text-xs font-medium text-muted-foreground">{cliente} · {grupo}</p>
        {emTelaCheia ? (
          <Dialog.Title className={cn(tituloSecao, "mt-1 wrap-break-word")}>{resumo}</Dialog.Title>
        ) : (
          <h3 ref={titulo} tabIndex={-1} id="pulse-detalhe" className={cn(tituloSecao, "mt-1 wrap-break-word")}>{resumo}</h3>
        )}
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-sm bg-muted px-2 py-1 leading-tight font-medium">{tipos[evento.tipo]}</span>
          <span className={cn("inline-flex items-center gap-1 rounded-sm bg-primary/10 px-2 py-1 leading-tight font-medium text-primary-strong",
            vencido && "bg-destructive/10 text-destructive",
            !editavel && "bg-muted text-muted-foreground")}>
            {vencido && <CircleAlert className="size-3" aria-hidden />}
            {vencido ? "Prazo vencido" : evento.estado === "confirmado" ? "Em aberto" : estados[evento.estado]}
          </span>
        </div>
      </header>

      <form key={evento.versao} onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {emTelaCheia && erroAoSalvar && <p role="alert" className="rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive">{erroAoSalvar}</p>}
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/45 p-3">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Responsável</dt>
              <dd className="mt-1 wrap-break-word text-[13px] leading-snug font-medium">
                {responsavel ?? (evento.responsavel_id ? equipe.carregando ? "Carregando…" : "Indisponível" : "Sem responsável")}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Prazo</dt>
              <dd className={cn("mt-1 text-[13px] leading-snug font-medium tabular-nums", vencido && "text-destructive")}>
                {evento.prazo ? <time dateTime={evento.prazo}>{dataHora(evento.prazo)}</time> : "Sem prazo"}
              </dd>
            </div>
          </dl>

          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold"><MessageSquareText className="size-4 text-muted-foreground" aria-hidden />Mensagem do grupo</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {origem.dados?.participante?.nome && <>{origem.dados.participante.nome} · </>}
              <time dateTime={evento.origem.enviada_em} className="tabular-nums">{dataHora(evento.origem.enviada_em)}</time>
            </p>
            <blockquote className="mt-3 max-w-prose whitespace-pre-wrap wrap-break-word border-l-2 border-primary/50 bg-muted/40 px-3 py-2 text-sm leading-relaxed">{evidencia}</blockquote>
            {origem.erro && <p role="alert" className="mt-2 text-xs text-destructive">A mensagem completa não carregou. Use Atualizar para tentar novamente.</p>}
            {origem.carregando && !origem.dados && <p role="status" className="mt-2 text-xs text-muted-foreground">Carregando mensagem completa…</p>}
            {mensagem && mensagem !== evidencia && (
              <details className="group mt-2">
                <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium text-primary-strong outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />Ver mensagem completa
                </summary>
                <p className="mt-1 max-w-prose whitespace-pre-wrap wrap-break-word text-sm leading-relaxed">{origem.dados?.texto}</p>
              </details>
            )}
          </div>

          {editavel && equipe.erro && <p role="alert" className="text-xs text-destructive">A lista de responsáveis não carregou. Use Atualizar para tentar novamente.</p>}
          {editavel && (
            <details className="group rounded-lg border border-border/75">
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-md px-3 text-sm font-medium outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                Editar dados <ChevronDown className="size-4 text-muted-foreground group-open:rotate-180" aria-hidden />
              </summary>
              <fieldset disabled={desabilitado} className="grid min-w-0 gap-3 border-t border-border/75 p-3 sm:grid-cols-2">
                <label className={rotulo + " sm:col-span-2"}>Resumo
                  <textarea name="resumo" className={campo + " min-h-20 resize-y py-2"} maxLength={600} required defaultValue={resumo}
                    onInvalid={(e) => { const ancora = e.currentTarget.closest("details"); if (ancora) ancora.open = true; }} />
                </label>
                <label className={rotulo}>Tipo
                  <select name="tipo" className={campoCompacto} defaultValue={evento.tipo}>
                    {Object.entries(tipos).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
                  </select>
                </label>
                <label className={rotulo}>Responsável
                  <select name="responsavel_id" className={campoCompacto} defaultValue={evento.responsavel_id ?? ""}>
                    <option value="">Sem responsável</option>
                    {evento.responsavel_id && !responsavel && <option value={evento.responsavel_id}>Responsável indisponível</option>}
                    {equipe.dados?.map((pessoa) => <option key={pessoa.id} value={pessoa.id}>{pessoa.nome}</option>)}
                  </select>
                </label>
                <label className={rotulo}>Prazo
                  <input name="prazo" type="datetime-local" className={campoCompacto} defaultValue={prazoLocal} />
                </label>
                <Button type="submit" variant="outline" size="sm" className="self-end justify-self-start" value="salvar">Salvar ajustes</Button>
              </fieldset>
            </details>
          )}
        </div>

        {editavel && (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/75 bg-card px-4 py-3 sm:px-5">
            <AlertDialog.Root>
              <AlertDialog.Trigger asChild>
                <Button type="button" variant="ghost" size="sm" disabled={desabilitado} className="text-muted-foreground">Descartar</Button>
              </AlertDialog.Trigger>
              <AlertDialog.Portal>
                <AlertDialog.Overlay className="fixed inset-0 z-[80] bg-black/45" />
                <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[81] w-[calc(100%-2rem)] max-w-sm -translate-1/2 rounded-xl border bg-card p-4 shadow-xl">
                  <AlertDialog.Title className="text-base font-semibold">Descartar este item?</AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-muted-foreground">Ele sai do atendimento e fica no histórico de descartados.</AlertDialog.Description>
                  <div className="mt-4 flex justify-end gap-2">
                    <AlertDialog.Cancel asChild><Button type="button" variant="outline" size="sm">Cancelar</Button></AlertDialog.Cancel>
                    <AlertDialog.Action asChild>
                      <Button type="button" variant="destructive" size="sm" onClick={() => {
                        const botao = descartar.current;
                        if (botao) botao.form?.requestSubmit(botao);
                      }}>Descartar item</Button>
                    </AlertDialog.Action>
                  </div>
                </AlertDialog.Content>
              </AlertDialog.Portal>
            </AlertDialog.Root>
            <Button type="submit" value={acaoPrincipal} disabled={desabilitado}>
              <Check aria-hidden />{salvando ? "Salvando…" : acaoPrincipal === "confirmar" ? "Confirmar item" : "Marcar como resolvido"}
            </Button>
            <button type="submit" ref={descartar} value="descartar" hidden tabIndex={-1} />
          </footer>
        )}
      </form>
    </section>
  );
}
