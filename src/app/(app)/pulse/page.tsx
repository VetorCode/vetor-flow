"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { criarClienteNavegador } from "@/lib/supabase/client";

const tipos = {
  pedido: "Pedido",
  prazo: "Prazo",
  aprovacao: "Aprovação",
  decisao: "Decisão",
  bloqueio: "Bloqueio",
  reclamacao: "Reclamação",
  mudanca_escopo: "Mudança de escopo",
  risco: "Risco",
  elogio: "Elogio",
};
const papeis = {
  cliente: "Cliente",
  stakeholder: "Stakeholder",
  cs_vetor: "CS Vetor",
  operacao_vetor: "Operação Vetor",
  desconhecido: "Desconhecido",
};
const estados = {
  pendente: "Pendentes",
  confirmado: "Confirmados",
  resolvido: "Resolvidos",
  descartado: "Descartados",
};
const campo =
  "min-w-0 rounded-lg border bg-background px-3 py-2 text-sm text-foreground";
const botao =
  "rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";
const principal =
  "rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";
function opcoes(itens: Record<string, string>) {
  return Object.entries(itens).map(([v, n]) => (
    <option key={v} value={v}>
      {n}
    </option>
  ));
}
function data(t: string | null) {
  return t
    ? new Date(t).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Sem registro";
}
function local(t: string | null) {
  if (!t) return "";
  const d = new Date(t);
  return new Date(d.getTime() - 60000 * d.getTimezoneOffset())
    .toISOString()
    .slice(0, 16);
}
function silencio(t: string | null) {
  if (!t) return "—";
  const min = Math.max(
    0,
    Math.floor((Date.now() - new Date(t).getTime()) / 60000),
  );
  return min < 60
    ? min + " min"
    : Math.floor(min / 60) + "h " + (min % 60) + "min";
}
type Pessoa = { id: string; nome: string };
type Grupo = Pessoa & {
  ativo: boolean;
  cliente_id: string;
  sla_minutos: number;
  jid: string;
};
type Indicador = Pessoa & {
  abertos: number;
  vencidos: number;
  fora_sla: number;
  primeira_resposta_min: number | null;
  resolucao_min: number | null;
  ultimo_cliente: string | null;
  ultima_vetor: string | null;
  mudancas_escopo: number;
  participacao: Record<string, number> | null;
};
type Participante = Pessoa & {
  cliente_id: string;
  papel: string;
  remetente: string;
};
type Mensagem = {
  grupo_id: string;
  texto: string;
  enviada_em: string;
  externa_id: string;
  tipo: string;
  estado: string;
  participante_id: string;
};
type Evento = {
  id: string;
  tipo: string;
  resumo: string;
  estado: string;
  confianca: number;
  evidencia: string;
  versao: number;
  responsavel_id: string | null;
  prazo: string | null;
  pulse_mensagens: Mensagem;
};
type Dados = {
  clientes: Pessoa[];
  grupos: Grupo[];
  equipe: Pessoa[];
  indicadores: Indicador[];
  pessoas: Participante[];
  eventos: Evento[];
  falhas: Mensagem[];
};
const abas = [
  "Inbox",
  "Indicadores",
  "Participantes",
  "Grupos",
  "Revisão técnica",
];
const tamanho = 40;
export default function Pulse() {
  const [db] = useState(criarClienteNavegador);
  const [dados, setDados] = useState<Dados>();
  const [aba, setAba] = useState(0);
  const [filtro, setFiltro] = useState("pendente");
  const [pagina, setPagina] = useState(0);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(true);
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    let vivo = true;
    async function carregar() {
      const consultas = await Promise.all([
        db.from("clientes").select("id,nome").order("nome"),
        db.from("pulse_grupos").select("*").order("nome"),
        db.from("pulse_equipe").select("*").order("nome"),
        db.from("pulse_indicadores").select("*").order("nome"),
        db.from("pulse_participantes").select("*").order("nome"),
        db
          .from("pulse_eventos")
          .select(
            "*,pulse_mensagens!inner(grupo_id,texto,enviada_em,externa_id,tipo,estado,participante_id)",
          )
          .eq("estado", filtro)
          .order("criado_em", { ascending: false })
          .range(pagina * tamanho, (pagina + 1) * tamanho),
        db
          .from("pulse_mensagens")
          .select(
            "grupo_id,texto,enviada_em,externa_id,tipo,estado,participante_id",
          )
          .in("estado", ["erro", "revisao"])
          .order("enviada_em", { ascending: false })
          .limit(100),
      ]);
      if (!vivo) return;
      const falha = consultas.find((c) => c.error);
      if (falha) throw new Error(falha.error?.code);
      const [clientes, grupos, equipe, indicadores, pessoas, eventos, falhas] =
        consultas.map((c) => c.data);
      setDados({
        clientes,
        grupos,
        equipe,
        indicadores,
        pessoas,
        eventos,
        falhas,
      } as Dados);
    }
    carregar()
      .catch(() => {
        if (vivo)
          setErro(
            "Falha ao carregar o Pulse. Verifique o acesso e a migração do banco.",
          );
      })
      .finally(() => {
        if (vivo) setOcupado(false);
      });
    return () => {
      vivo = false;
    };
  }, [db, versao, filtro, pagina]);
  function atualizar() {
    setErro("");
    setOcupado(true);
    setVersao((v) => v + 1);
  }
  async function enviar(
    e: FormEvent<HTMLFormElement>,
    acao: string,
    extras: Record<string, unknown> = {},
  ) {
    e.preventDefault();
    if (ocupado) return;
    const form = e.currentTarget;
    const valores = Object.fromEntries(new FormData(form));
    const comando =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || acao;
    if (valores.prazo)
      valores.prazo = new Date(String(valores.prazo)).toISOString();
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      const { error } = await db.rpc("pulse_revisar", {
        acao: comando,
        dados: { ...valores, ...extras },
      });
      if (error) throw error;
      if (acao === "vincular") form.reset();
      setAviso("Alteração registrada.");
      atualizar();
    } catch {
      setErro(
        "Não foi possível salvar. Confira os campos e atualize os dados antes de tentar novamente.",
      );
      setOcupado(false);
    }
  }
  const grupos = new Map(dados?.grupos.map((g) => [g.id, g.nome]));
  const clientes = new Map(dados?.clientes.map((c) => [c.id, c.nome]));
  const nomes = new Map(dados?.pessoas.map((p) => [p.id, p.nome]));
  const lista = (p: Pessoa) => (
    <option key={p.id} value={p.id}>
      {p.nome}
    </option>
  );
  const vazio = (
    <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
      Nenhum registro nesta visualização.
    </p>
  );
  return (
    <main className="mx-auto max-w-6xl space-y-5 p-5 md:p-8">
      <header className="flex items-center justify-between">
        <h1 className="flex items-center gap-3 text-2xl font-semibold">
          <Activity className="text-primary" />
          Vetor Pulse
        </h1>
        <button className={botao} disabled={ocupado} onClick={atualizar}>
          <RefreshCw className="mr-2 inline size-4" />
          Atualizar
        </button>
      </header>
      <nav className="flex flex-wrap gap-2 border-b pb-3">
        {abas.map((a, i) => (
          <button
            className={aba === i ? principal : botao}
            key={a}
            onClick={() => setAba(i)}
          >
            {a}
          </button>
        ))}
      </nav>
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {ocupado ? "Carregando…" : aviso}
      </p>
      {dados && (
        <fieldset disabled={ocupado} className="min-w-0 space-y-4">
          {!dados.grupos.length && aba !== 3 && (
            <button className={principal} onClick={() => setAba(3)}>
              Vincular primeiro grupo
            </button>
          )}
          {aba === 0 && (
            <>
              <select
                aria-label="Estado dos eventos"
                className={campo}
                value={filtro}
                onChange={(e) => {
                  setFiltro(e.target.value);
                  setPagina(0);
                  atualizar();
                }}
              >
                {opcoes(estados)}
              </select>
              {!dados.eventos.length && vazio}
              {dados.eventos.slice(0, tamanho).map((item) => {
                const m = item.pulse_mensagens;
                return (
                  <form
                    key={item.id + item.versao}
                    className="space-y-4 rounded-xl border p-5"
                    onSubmit={(e) =>
                      enviar(e, "salvar", { id: item.id, versao: item.versao })
                    }
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong>
                        {grupos.get(m.grupo_id)} ·{" "}
                        {nomes.get(m.participante_id)}
                      </strong>
                      <span className="text-sm text-muted-foreground">
                        {data(m.enviada_em)} · Confiança{" "}
                        {Math.round(item.confianca * 100)}%
                      </span>
                    </div>
                    <blockquote className="border-l-2 border-primary pl-4 break-words">
                      {item.evidencia}
                    </blockquote>
                    <details className="text-sm">
                      <summary className="cursor-pointer">
                        Mensagem de origem
                      </summary>
                      <p className="my-2 whitespace-pre-wrap break-words">
                        {m.texto}
                      </p>
                      <code>{m.externa_id}</code>
                    </details>
                    <fieldset
                      className="grid gap-3 md:grid-cols-3"
                      disabled={["resolvido", "descartado"].includes(
                        item.estado,
                      )}
                    >
                      <label className="grid gap-1 text-sm">
                        Tipo
                        <select
                          name="tipo"
                          className={campo}
                          defaultValue={item.tipo}
                        >
                          {opcoes(tipos)}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm">
                        Responsável
                        <select
                          name="responsavel_id"
                          className={campo}
                          defaultValue={item.responsavel_id || ""}
                        >
                          <option value="">Sem responsável</option>
                          {dados.equipe.map(lista)}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm">
                        Prazo local
                        <input
                          type="datetime-local"
                          className={campo}
                          name="prazo"
                          defaultValue={local(item.prazo)}
                        />
                      </label>
                      <textarea
                        aria-label="Resumo"
                        name="resumo"
                        className={campo + " md:col-span-3"}
                        required
                        maxLength={600}
                        defaultValue={item.resumo}
                      />
                      {["pendente", "confirmado"].includes(item.estado) && (
                        <div className="flex flex-wrap gap-2 md:col-span-3">
                          <button
                            className={principal}
                            value={
                              item.estado === "pendente"
                                ? "confirmar"
                                : "resolver"
                            }
                          >
                            {item.estado === "pendente"
                              ? "Confirmar"
                              : "Resolver"}
                          </button>
                          <button className={botao} value="salvar">
                            Salvar ajustes
                          </button>
                          <button className={botao} value="descartar">
                            Descartar
                          </button>
                        </div>
                      )}
                    </fieldset>
                  </form>
                );
              })}
              <div className="flex gap-2">
                {pagina > 0 && (
                  <button
                    className={botao}
                    onClick={() => {
                      setPagina(pagina - 1);
                      atualizar();
                    }}
                  >
                    Anterior
                  </button>
                )}
                {dados.eventos.length > tamanho && (
                  <button
                    className={botao}
                    onClick={() => {
                      setPagina(pagina + 1);
                      atualizar();
                    }}
                  >
                    Próxima
                  </button>
                )}
              </div>
            </>
          )}
          {aba === 1 && (
            <>
              <p className="text-sm">
                Desde a vinculação. Tempos em minutos corridos para pedidos
                confirmados ou resolvidos. A primeira resposta considera a
                próxima fala da Vetor no grupo ou uma resposta direta ao pedido.
              </p>
              {dados.indicadores.map((i) => (
                <article key={i.id} className="rounded-xl border p-5">
                  <strong>
                    {i.nome} · SLA de{" "}
                    {dados.grupos.find((g) => g.id === i.id)?.sla_minutos} min
                  </strong>
                  <dl className="my-5 grid grid-cols-2 gap-4 md:grid-cols-4">
                    {Object.entries({
                      Abertos: i.abertos,
                      Vencidos: i.vencidos,
                      "Fora do SLA": i.fora_sla,
                      "Mudanças de escopo": i.mudancas_escopo,
                      "1ª resposta média": i.primeira_resposta_min,
                      "Resolução média": i.resolucao_min,
                      "Silêncio do cliente": silencio(i.ultimo_cliente),
                      "Silêncio da Vetor": silencio(i.ultima_vetor),
                    }).map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-sm text-muted-foreground">{k}</dt>
                        <dd className="text-2xl font-semibold">{v ?? "—"}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-sm">
                    Mensagens por papel ·{" "}
                    {Object.entries(papeis)
                      .map(([k, v]) => v + " " + (i.participacao?.[k] || 0))
                      .join(" · ")}
                  </p>
                </article>
              ))}
            </>
          )}
          {aba === 2 &&
            (!dados.pessoas.length
              ? vazio
              : dados.pessoas.map((p) => (
                  <form
                    key={p.id}
                    onSubmit={(e) => enviar(e, "papel", { id: p.id })}
                    className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
                  >
                    <div className="mr-auto">
                      <strong>{p.nome}</strong>
                      <div className="text-sm">
                        {clientes.get(p.cliente_id)} · {p.remetente}
                      </div>
                    </div>
                    <select
                      aria-label="Papel"
                      name="papel"
                      defaultValue={p.papel}
                      className={campo}
                    >
                      {opcoes(papeis)}
                    </select>
                    <button className={botao}>Salvar</button>
                  </form>
                )))}
          {aba === 3 && (
            <>
              <form
                className="grid gap-3 rounded-xl border p-5 md:grid-cols-2"
                onSubmit={(e) => enviar(e, "vincular")}
              >
                <label className="grid gap-1 text-sm">
                  Cliente
                  <select required name="cliente_id" className={campo}>
                    <option value="">Escolha o cliente</option>
                    {dados.clientes.map(lista)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  Nome do grupo
                  <input required name="nome" className={campo} />
                </label>
                <label className="grid gap-1 text-sm">
                  ID do grupo na Evolution
                  <input
                    required
                    name="jid"
                    placeholder="…@g.us"
                    className={campo}
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  SLA em minutos
                  <input
                    required
                    className={campo}
                    type="number"
                    min="1"
                    max="43200"
                    defaultValue={60}
                    name="sla_minutos"
                  />
                </label>
                <button className={principal}>Vincular e iniciar coleta</button>
              </form>
              {dados.grupos.map((g) => (
                <form
                  key={g.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
                  onSubmit={(e) =>
                    enviar(e, "grupo", {
                      id: g.id,
                      ativo: !g.ativo,
                      sla_minutos: g.sla_minutos,
                    })
                  }
                >
                  <span className="mr-auto">
                    {clientes.get(g.cliente_id)} · {g.nome} · {g.jid}
                  </span>
                  <button className={botao}>
                    {g.ativo ? "Pausar" : "Retomar"}
                  </button>
                </form>
              ))}
            </>
          )}
          {aba === 4 &&
            (!dados.falhas.length
              ? vazio
              : dados.falhas.map((m) => (
                  <article
                    key={m.grupo_id + m.externa_id}
                    className="rounded-xl border p-4"
                  >
                    <strong>
                      {grupos.get(m.grupo_id)} · {m.tipo} · {data(m.enviada_em)}
                    </strong>
                    <p>
                      {m.estado === "erro"
                        ? "Falha após três tentativas"
                        : "Revisão manual"}{" "}
                      · {m.externa_id}
                    </p>
                    <p>{m.texto}</p>
                  </article>
                )))}
        </fieldset>
      )}
    </main>
  );
}
