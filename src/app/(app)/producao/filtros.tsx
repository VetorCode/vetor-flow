import Link from "next/link";
import { CalendarDays, Columns3, List, Search } from "lucide-react";
import { somarMeses } from "@/lib/producao";
import { Recolhivel } from "./recolhivel";
import type { PerfilDeFiltros } from "@/lib/servicos";
import { seletor } from "@/lib/estilos";
import { PRIORIDADE } from "@/lib/pedidos";
import {
  STATUS_FILTRO,
  VISTAS,
  enderecoProducao,
  filtrosAtivos,
  type Filtros,
  type Vista,
} from "@/lib/producao";
import { cn } from "@/lib/utils";
import type { carregarProducao } from "./dados";

type Dados = Awaited<ReturnType<typeof carregarProducao>>;

const ICONES: Record<Vista, React.ReactNode> = {
  tabela: <List className="size-4" aria-hidden="true" />,
  kanban: <Columns3 className="size-4" aria-hidden="true" />,
  calendario: <CalendarDays className="size-4" aria-hidden="true" />,
};

/** Alternador de visão e barra de filtros. Tudo vai na URL: dá para copiar, voltar e favoritar. */
export function BarraProducao({
  f,
  dados,
  mes,
  hojeMes,
  perfil,
}: {
  f: Filtros;
  dados: Dados;
  mes: string;
  hojeMes: string;
  perfil: PerfilDeFiltros;
}) {
  const anoAtual = Number(hojeMes.slice(0, 4));
  const semestres = [`${anoAtual}-1`, `${anoAtual}-2`];
  const temasVisiveis = dados.temas.filter(
    (t) => !f.cliente || t.cliente_id === f.cliente,
  );
  const marcasVisiveis = dados.marcas.filter(
    (m) => !f.cliente || m.cliente_id === f.cliente,
  );
  const plataformas = [
    ...new Set(
      [...dados.pecas.map((p) => p.plataforma), f.plataforma].filter(
        (x): x is string => !!x,
      ),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const proximoMes = somarMeses(hojeMes, 1);
  const ativos = filtrosAtivos(f);
  const campo = "flex min-w-36 flex-1 flex-col gap-1";
  const rotulo = "text-xs text-muted-foreground";

  return (
    <Recolhivel
      ativos={ativos}
      topo={
        <>
          <nav
            aria-label="Forma de ver"
            className="flex gap-1 rounded-lg border bg-card p-1"
          >
            {(Object.keys(VISTAS) as Vista[]).map((v) => (
              <Link
                key={v}
                href={enderecoProducao(f, { vista: v })}
                aria-current={f.vista === v ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm",
                  f.vista === v
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {ICONES[v]}
                {VISTAS[v]}
              </Link>
            ))}
          </nav>
          <nav aria-label="Atalhos" className="flex flex-wrap gap-1">
            <Link
              href={enderecoProducao(f, {
                responsavel: f.responsavel === "eu" ? null : "eu",
              })}
              aria-pressed={f.responsavel === "eu"}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                f.responsavel === "eu"
                  ? "border-primary bg-accent font-semibold text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              Minhas
            </Link>
            <Link
              href={enderecoProducao(f, {
                status: f.status === "atrasadas" ? "abertas" : "atrasadas",
              })}
              aria-pressed={f.status === "atrasadas"}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                f.status === "atrasadas"
                  ? "border-destructive bg-red-50 font-semibold text-destructive"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              Atrasadas
            </Link>
            {perfil.mesesRapidos &&
              (
                [
                  ["Este mês", hojeMes],
                  ["Próximo mês", proximoMes],
                ] as const
              ).map(([nome, valor]) => {
                const ligado = f.mes === valor && !f.semestre && !f.bimestre;
                return (
                  <Link
                    key={valor}
                    href={enderecoProducao(f, {
                      mes: ligado ? null : valor,
                      semestre: null,
                      bimestre: null,
                      ...(f.vista === "kanban" && !ligado
                        ? { vista: "calendario" as const }
                        : {}),
                    })}
                    aria-pressed={ligado}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm",
                      ligado
                        ? "border-primary bg-accent font-semibold text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {nome}
                  </Link>
                );
              })}
            {perfil.semestre &&
              semestres.map((sm) => {
                const ligado = f.semestre === sm;
                return (
                  <Link
                    key={sm}
                    href={enderecoProducao(f, {
                      semestre: ligado ? null : sm,
                      bimestre: null,
                      mes: null,
                      // um período longo se lê melhor em lista
                      ...(!ligado && f.vista !== "tabela"
                        ? { vista: "tabela" as const }
                        : {}),
                    })}
                    aria-pressed={ligado}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm",
                      ligado
                        ? "border-primary bg-accent font-semibold text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {sm.slice(5)}º semestre
                  </Link>
                );
              })}
          </nav>
        </>
      }
    >
      <form
        action="/producao"
        className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3"
      >
        <input type="hidden" name="vista" value={f.vista} />
        {f.servico && <input type="hidden" name="servico" value={f.servico} />}
        {f.semestre && (
          <input type="hidden" name="semestre" value={f.semestre} />
        )}
        {f.vista === "calendario" && (
          <input type="hidden" name="mes" value={mes} />
        )}
        {f.vista === "calendario" && (
          <input type="hidden" name="cal" value={f.cal} />
        )}
        <div className="flex min-w-44 flex-[2] flex-col gap-1">
          <label htmlFor="f-q" className={rotulo}>
            Buscar peça
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="f-q"
              name="q"
              defaultValue={f.q}
              placeholder="Título da peça"
              maxLength={80}
              className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-8 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
          </div>
        </div>
        <div className={campo}>
          <label htmlFor="f-cliente" className={rotulo}>
            Cliente
          </label>
          <select
            id="f-cliente"
            name="cliente"
            defaultValue={f.cliente ?? ""}
            className={cn(seletor, "h-9")}
          >
            <option value="">Todos</option>
            {dados.clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div className={campo}>
          <label htmlFor="f-resp" className={rotulo}>
            Responsável
          </label>
          <select
            id="f-resp"
            name="responsavel"
            defaultValue={f.responsavel ?? ""}
            className={cn(seletor, "h-9")}
          >
            <option value="">Todos</option>
            <option value="eu">Eu</option>
            <option value="sem">Sem responsável</option>
            {dados.membros.map((m) => (
              <option key={m.pessoa_id} value={m.pessoa_id}>
                {m.nome}
              </option>
            ))}
          </select>
        </div>
        <div className={campo}>
          <label htmlFor="f-etapa" className={rotulo}>
            Etapa
          </label>
          <select
            id="f-etapa"
            name="etapa"
            defaultValue={f.etapa ?? ""}
            className={cn(seletor, "h-9")}
          >
            <option value="">Todas</option>
            {dados.todasEtapas.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </div>
        <div className={campo}>
          <label htmlFor="f-status" className={rotulo}>
            Situação
          </label>
          <select
            id="f-status"
            name="status"
            defaultValue={f.status}
            className={cn(seletor, "h-9")}
          >
            {Object.entries(STATUS_FILTRO).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className={campo}>
          <label htmlFor="f-formato" className={rotulo}>
            Formato
          </label>
          <select
            id="f-formato"
            name="formato"
            defaultValue={f.formato ?? ""}
            className={cn(seletor, "h-9")}
          >
            <option value="">Todos</option>
            {dados.formatos.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </div>
        {perfil.bimestre && (
          <div className={campo}>
            <label htmlFor="f-bimestre" className={rotulo}>
              Bimestre de {anoAtual}
            </label>
            <select
              id="f-bimestre"
              name="bimestre"
              defaultValue={f.bimestre ?? ""}
              className={cn(seletor, "h-9")}
            >
              <option value="">Todos</option>
              {[1, 2, 3, 4, 5, 6].map((b) => (
                <option key={b} value={`${anoAtual}-${b}`}>
                  {b}º bimestre
                </option>
              ))}
            </select>
          </div>
        )}
        {perfil.tema && (
          <div className={campo}>
            <label htmlFor="f-tema" className={rotulo}>
              Tema (linha editorial)
            </label>
            <select
              id="f-tema"
              name="tema"
              defaultValue={f.tema ?? ""}
              className={cn(seletor, "h-9")}
            >
              <option value="">Todos</option>
              {temasVisiveis.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.frente} · {t.nome}
                </option>
              ))}
            </select>
          </div>
        )}
        {marcasVisiveis.length > 0 && (
          <div className={campo}>
            <label htmlFor="f-marca" className={rotulo}>
              Marca
            </label>
            <select
              id="f-marca"
              name="marca"
              defaultValue={f.marca ?? ""}
              className={cn(seletor, "h-9")}
            >
              <option value="">Todas</option>
              {marcasVisiveis.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </div>
        )}
        {perfil.plataforma && (
          <div className={campo}>
            <label htmlFor="f-plataforma" className={rotulo}>
              Plataforma
            </label>
            <select
              id="f-plataforma"
              name="plataforma"
              defaultValue={f.plataforma ?? ""}
              className={cn(seletor, "h-9")}
            >
              <option value="">Todas</option>
              {plataformas.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={campo}>
          <label htmlFor="f-prioridade" className={rotulo}>
            Prioridade
          </label>
          <select
            id="f-prioridade"
            name="prioridade"
            defaultValue={f.prioridade ?? ""}
            className={cn(seletor, "h-9")}
          >
            <option value="">Todas</option>
            {Object.entries(PRIORIDADE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {f.vista === "tabela" && (
          <div className="flex w-40 flex-col gap-1">
            <label htmlFor="f-mes" className={rotulo}>
              Publicação em
            </label>
            <input
              id="f-mes"
              type="month"
              name="mes"
              defaultValue={f.mes ?? ""}
              className="h-9 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            />
          </div>
        )}
        <div className="flex items-center gap-2">
          {f.cliente && (
            <Link
              href={`/clientes/${f.cliente}/planejamento`}
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Planejamento do cliente
            </Link>
          )}
          <button
            type="submit"
            className="h-9 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-strong"
          >
            Filtrar
          </button>
          {(ativos > 0 || f.mes || f.semestre || f.bimestre) && (
            <Link
              href={enderecoProducao(f, {
                cliente: null,
                responsavel: null,
                etapa: null,
                status: "abertas",
                prioridade: null,
                formato: null,
                tema: null,
                plataforma: null,
                marca: null,
                semestre: null,
                bimestre: null,
                q: "",
                mes: f.vista === "calendario" ? f.mes : null,
              })}
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Limpar{ativos > 0 ? ` (${ativos})` : ""}
            </Link>
          )}
        </div>
      </form>
    </Recolhivel>
  );
}
