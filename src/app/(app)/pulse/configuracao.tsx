import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { campo, dataHora, ler, papeis, rotulo, useConsulta, type BancoPulse, type BasePulse, type SalvarPulse } from "./dados";

const secoes = [
  { id: "grupos", nome: "Grupos" },
  { id: "participantes", nome: "Participantes" },
  { id: "revisao", nome: "Mensagens com problema" },
] as const;

type Props = { db: BancoPulse; base: BasePulse; revisao: number; salvando: boolean; salvar: SalvarPulse };

export function Configuracao(props: Props) {
  const [secao, setSecao] = useState<(typeof secoes)[number]["id"]>("grupos");
  return (
    <section aria-labelledby="pulse-configuracao" className="min-w-0 rounded-xl border bg-card shadow-xs">
      <div className="border-b p-4 sm:p-5">
        <h2 id="pulse-configuracao" className="text-lg font-semibold tracking-tight">Configuração do Pulse</h2>
        <nav aria-label="Configuração do Pulse" className="mt-3 flex flex-wrap gap-1 rounded-lg bg-muted/45 p-1 sm:w-fit">
          {secoes.map(({ id, nome }) => (
            <button type="button" key={id} aria-current={secao === id ? "page" : undefined} onClick={() => setSecao(id)}
              className={cn("min-h-9 rounded-md px-3 text-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                secao === id ? "bg-card text-primary-strong shadow-xs" : "text-muted-foreground")}>
              {nome}
            </button>
          ))}
        </nav>
      </div>
      {secao === "grupos" && <Grupos {...props} />}
      {secao === "participantes" && <Participantes {...props} />}
      {secao === "revisao" && <Revisao {...props} />}
    </section>
  );
}

function Grupos({ base, salvando, salvar }: Props) {
  async function vincular(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await salvar("vincular", Object.fromEntries(new FormData(form)))) form.reset();
  }

  return (
    <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="rounded-lg border bg-background p-4">
        <h3 className="font-semibold">Vincular grupo</h3>
        <p className="mt-1 text-sm text-muted-foreground">Conecte um grupo do WhatsApp ao cliente.</p>
        {!base.clientes.length ? <p className="mt-4 text-sm">Cadastre um cliente para vincular um grupo.</p> : (
          <form className="mt-4" onSubmit={vincular}>
            <fieldset disabled={salvando} className="grid min-w-0 gap-3">
              <label className={rotulo}>Cliente
                <select required name="cliente_id" className={campo}>
                  <option value="">Escolha o cliente</option>
                  {base.clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>)}
                </select>
              </label>
              <label className={rotulo}>Nome do grupo
                <input required name="nome" maxLength={120} className={campo} />
              </label>
              <label className={rotulo}>Código do grupo
                <input required name="jid" placeholder="…@g.us" className={campo} />
              </label>
              <label className={rotulo}>Meta de resposta em minutos
                <input required type="number" min="1" max="43200" defaultValue={60} name="sla_minutos" className={campo} />
              </label>
              <Button type="submit" className="justify-self-start">Vincular e iniciar coleta</Button>
            </fieldset>
          </form>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="mb-3 font-semibold">Grupos vinculados</h3>
        {!base.grupos.length && <p className="text-sm text-muted-foreground">Nenhum grupo vinculado.</p>}
        <ul className="divide-y rounded-lg border empty:hidden">
          {base.grupos.map((grupo) => (
            <li key={grupo.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{grupo.nome}</p>
                <p className="mt-1 text-xs text-muted-foreground">{base.clientes.find((cliente) => cliente.id === grupo.cliente_id)?.nome ?? "Cliente"} · Meta de resposta de {grupo.sla_minutos} min · {grupo.ativo ? "Ativo" : "Pausado"}</p>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={salvando} onClick={() => void salvar("grupo", { id: grupo.id, ativo: !grupo.ativo, sla_minutos: grupo.sla_minutos })}>
                {grupo.ativo ? "Pausar" : "Retomar"}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Participantes({ db, base, revisao, salvando, salvar }: Props) {
  const carregar = useCallback((signal: AbortSignal) => ler(db.from("pulse_participantes")
    .select("id,cliente_id,nome,papel").order("nome").abortSignal(signal)), [db]);
  const { dados, erro, carregando } = useConsulta(carregar, revisao);
  return (
    <div className="p-4 sm:p-5" aria-busy={carregando}>
      {erro && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os participantes. Use Atualizar para tentar novamente.</p>}
      {!dados && carregando && <p role="status" className="text-sm text-muted-foreground">Carregando participantes…</p>}
      {dados?.length === 0 && !carregando && !erro && <p className="text-sm text-muted-foreground">Os participantes aparecem conforme as mensagens dos grupos chegam.</p>}
      <ul className="divide-y rounded-lg border empty:hidden">
        {dados?.map((pessoa) => (
          <li key={pessoa.id} className="px-4 py-3">
            <form key={pessoa.papel} className="flex flex-wrap items-center gap-3" onSubmit={(e) => {
              e.preventDefault();
              void salvar("papel", { id: pessoa.id, papel: new FormData(e.currentTarget).get("papel") });
            }}>
              <div className="mr-auto min-w-0">
                <p className="break-words text-sm font-medium">{pessoa.nome}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{base.clientes.find((cliente) => cliente.id === pessoa.cliente_id)?.nome}</p>
              </div>
              <select name="papel" aria-label={`Papel de ${pessoa.nome}`} className={campo + " max-w-48"} defaultValue={pessoa.papel} disabled={salvando || carregando || erro}>
                {Object.entries(papeis).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
              </select>
              <Button type="submit" variant="outline" size="sm" disabled={salvando || carregando || erro}>Salvar</Button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Revisao({ db, base, revisao }: Props) {
  const carregar = useCallback((signal: AbortSignal) => ler(db.from("pulse_mensagens")
    .select("id,grupo_id,texto,enviada_em,estado").in("estado", ["erro", "revisao"])
    .order("enviada_em", { ascending: false }).limit(100).abortSignal(signal)), [db]);
  const { dados, erro, carregando } = useConsulta(carregar, revisao);
  return (
    <div className="space-y-3 p-4 sm:p-5" aria-busy={carregando}>
      {erro && <p role="alert" className="text-sm text-destructive">Não foi possível carregar as mensagens. Use Atualizar para tentar novamente.</p>}
      {!dados && carregando && <p role="status" className="text-sm text-muted-foreground">Carregando mensagens…</p>}
      {dados?.length === 0 && !carregando && !erro && <p className="text-sm text-muted-foreground">Nenhuma mensagem com problema.</p>}
      {dados?.map((mensagem) => (
        <article key={mensagem.id} className="rounded-lg border px-4 py-3">
          <p className={cn("text-sm font-medium", mensagem.estado === "erro" && "text-destructive")}>{mensagem.estado === "erro" ? "Mensagem não analisada" : "Mensagem precisa de revisão"}</p>
          <p className="mt-1 break-words text-xs text-muted-foreground">
            {base.grupos.find((grupo) => grupo.id === mensagem.grupo_id)?.nome ?? "Grupo"} · {dataHora(mensagem.enviada_em)}
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">{mensagem.texto}</p>
        </article>
      ))}
    </div>
  );
}
