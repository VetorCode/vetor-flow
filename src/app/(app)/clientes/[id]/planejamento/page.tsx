import type { Metadata } from "next";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { temPermissao } from "@/lib/permissoes";
import { dataHoraBr } from "@/lib/arquivos";
import { hojeIso } from "@/lib/pedidos";
import {
  CORES_TEMA,
  FRENTES_SUGERIDAS,
  NIVEIS,
  nomeDoMesPlano,
  rotuloDoPeriodo,
  SITUACAO_PLANO,
  COR_SITUACAO_PLANO,
  type Nivel,
  type SituacaoPlano,
} from "@/lib/planejamento";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import {
  arquivarPlano,
  arquivarTema,
  criarPlano,
  criarTema,
  enviarPlano,
  reabrirPlano,
  salvarPlano,
} from "../../actions";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Planejamento editorial" };

type Plano = {
  id: string;
  nivel: Nivel;
  inicio: string;
  fim: string;
  titulo: string;
  diretriz: string | null;
  pai_id: string | null;
  situacao: SituacaoPlano;
  enviado_em: string | null;
  decidido_em: string | null;
  decidido_por_nome: string | null;
  comentario_cliente: string | null;
};
type Tema = {
  id: string;
  planejamento_id: string;
  frente: string;
  nome: string;
  descricao: string | null;
  cor: string;
};

const ORDEM_NIVEL: Record<Nivel, number> = {
  anual: 0,
  semestral: 1,
  mensal: 2,
};
const campoRotulo = "text-xs text-muted-foreground";

export default async function PlanejamentoPage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/planejamento">) {
  const { id } = await params;
  const { cliente } = await carregarCliente(id);
  const { ativo } = await obterSessao();
  const podeEditar =
    !!ativo && temPermissao(ativo.cargo.permissoes, "pedidos.triar");
  const hoje = hojeIso();
  const anoAtual = Number(hoje.slice(0, 4));
  const bruto = (await searchParams).ano;
  const anoParam = Number(Array.isArray(bruto) ? bruto[0] : bruto);
  const ano = anoParam >= 2020 && anoParam <= 2100 ? anoParam : anoAtual;

  const supabase = await criarClienteServidor();
  const { data: planosBd } = await supabase
    .from("planejamentos_editoriais")
    .select(
      "id, nivel, inicio, fim, titulo, diretriz, pai_id, situacao, enviado_em, decidido_em, decidido_por_nome, comentario_cliente",
    )
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .lte("inicio", `${ano}-12-31`)
    .gte("fim", `${ano}-01-01`);
  const planos = ((planosBd ?? []) as Plano[]).sort(
    (a, b) =>
      a.inicio.localeCompare(b.inicio) ||
      ORDEM_NIVEL[a.nivel] - ORDEM_NIVEL[b.nivel],
  );
  const ids = planos.map((p) => p.id);
  const { data: temasBd } = ids.length
    ? await supabase
        .from("temas_editoriais")
        .select("id, planejamento_id, frente, nome, descricao, cor")
        .in("planejamento_id", ids)
        .is("excluido_em", null)
        .order("frente")
        .order("ordem")
        .order("nome")
    : { data: [] };
  const temas = (temasBd ?? []) as Tema[];
  const { data: usoBd } = temas.length
    ? await supabase
        .from("pecas")
        .select("tema_id")
        .in(
          "tema_id",
          temas.map((t) => t.id),
        )
        .is("excluido_em", null)
        .limit(5000)
    : { data: [] };
  const uso = new Map<string, number>();
  for (const u of usoBd ?? [])
    uso.set(u.tema_id as string, (uso.get(u.tema_id as string) ?? 0) + 1);

  return (
    <>
      <p className="text-sm text-muted-foreground">
        A estratégia de comunicação do cliente: um plano por ano, por semestre e
        por mês, cada um com suas frentes e temas. Cada peça de produção pode
        receber um tema, e ele aparece no calendário editorial. O plano mensal
        herda a linha do semestre, e o semestre, a do ano.
      </p>

      <nav aria-label="Ano" className="flex items-center gap-2 text-sm">
        <Link
          href={`?ano=${ano - 1}`}
          className="rounded-md border bg-card px-3 py-1.5 hover:bg-muted"
        >
          {ano - 1}
        </Link>
        <span className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
          {ano}
        </span>
        <Link
          href={`?ano=${ano + 1}`}
          className="rounded-md border bg-card px-3 py-1.5 hover:bg-muted"
        >
          {ano + 1}
        </Link>
      </nav>

      {planos.length === 0 && (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">
          Nenhum plano de {ano} para {cliente.nome} ainda.
          {podeEditar
            ? " Crie o plano anual abaixo e desça para semestres e meses."
            : ""}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {planos.map((p) => {
          const doPlano = temas.filter((t) => t.planejamento_id === p.id);
          const frentes = [...new Set(doPlano.map((t) => t.frente))];
          const travado = p.situacao === "enviado" || p.situacao === "aprovado";
          const editavel = podeEditar && !travado;
          return (
            <section
              key={p.id}
              aria-label={`${NIVEIS[p.nivel]}: ${p.titulo}`}
              className={cn(
                "rounded-xl border bg-card p-5",
                p.nivel === "semestral" && "ml-3 sm:ml-6",
                p.nivel === "mensal" && "ml-6 sm:ml-12",
              )}
            >
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
                  {NIVEIS[p.nivel]}
                </span>
                <h2 className="text-base font-semibold">{p.titulo}</h2>
                <span className="text-sm text-muted-foreground first-letter:uppercase">
                  {rotuloDoPeriodo(p.nivel, p.inicio)}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    COR_SITUACAO_PLANO[p.situacao],
                  )}
                >
                  {SITUACAO_PLANO[p.situacao]}
                </span>
              </header>
              {p.situacao === "enviado" && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Enviado ao cliente em {dataHoraBr(p.enviado_em ?? "")}.
                  Aguardando a decisão dele.
                </p>
              )}
              {p.situacao === "aprovado" && (
                <p className="mt-2 text-sm text-green-800">
                  Aprovado por {p.decidido_por_nome ?? "o cliente"} em{" "}
                  {dataHoraBr(p.decidido_em ?? "")}.
                </p>
              )}
              {p.situacao === "ajustes" && (
                <p className="mt-2 rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-900">
                  <strong>
                    {p.decidido_por_nome ?? "O cliente"} pediu ajustes:
                  </strong>{" "}
                  {p.comentario_cliente}
                </p>
              )}
              {podeEditar && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!travado && (
                    <FormAcao acao={enviarPlano} mostrarOk>
                      <input
                        type="hidden"
                        name="cliente_id"
                        value={cliente.id}
                      />
                      <input type="hidden" name="id" value={p.id} />
                      <BotaoEnviar className="h-9">
                        {p.situacao === "ajustes"
                          ? "Reenviar para aprovação"
                          : "Enviar para aprovação do cliente"}
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                  {travado && (
                    <FormAcao acao={reabrirPlano}>
                      <input
                        type="hidden"
                        name="cliente_id"
                        value={cliente.id}
                      />
                      <input type="hidden" name="id" value={p.id} />
                      <BotaoEnviar variante="outline" className="h-9">
                        Reabrir para editar
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                </div>
              )}

              {editavel ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-primary">
                    Editar título e diretriz
                  </summary>
                  <FormAcao
                    acao={salvarPlano}
                    mostrarOk
                    className="mt-3 flex flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={p.id} />
                    <div className="flex min-w-48 flex-1 flex-col gap-1">
                      <label htmlFor={`t-${p.id}`} className={campoRotulo}>
                        Título
                      </label>
                      <Input
                        id={`t-${p.id}`}
                        name="titulo"
                        defaultValue={p.titulo}
                        required
                        maxLength={120}
                        className="h-9"
                      />
                    </div>
                    <div className="flex min-w-64 flex-[3] flex-col gap-1">
                      <label htmlFor={`d-${p.id}`} className={campoRotulo}>
                        Diretriz (o que queremos comunicar neste período)
                      </label>
                      <textarea
                        id={`d-${p.id}`}
                        name="diretriz"
                        defaultValue={p.diretriz ?? ""}
                        maxLength={4000}
                        rows={3}
                        className="rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
                      />
                    </div>
                    <BotaoEnviar variante="outline" className="h-9">
                      Salvar
                    </BotaoEnviar>
                  </FormAcao>
                  <FormAcao acao={arquivarPlano} className="mt-2">
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={p.id} />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Arquivar este plano e os temas dele
                    </button>
                  </FormAcao>
                </details>
              ) : (
                p.diretriz && (
                  <p className="mt-2 text-sm whitespace-pre-line">
                    {p.diretriz}
                  </p>
                )
              )}
              {editavel && p.diretriz && (
                <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">
                  {p.diretriz}
                </p>
              )}

              <div className="mt-4 flex flex-col gap-3">
                {frentes.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Sem temas ainda.
                  </p>
                )}
                {frentes.map((frente) => (
                  <div key={frente}>
                    <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {frente}
                    </h3>
                    <ul className="flex flex-wrap gap-2">
                      {doPlano
                        .filter((t) => t.frente === frente)
                        .map((t) => (
                          <li
                            key={t.id}
                            title={t.descricao ?? undefined}
                            className="flex items-center gap-2 rounded-full border bg-background py-1 pr-1.5 pl-3 text-sm"
                          >
                            <span
                              aria-hidden="true"
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: t.cor }}
                            />
                            <span>{t.nome}</span>
                            <span className="text-xs text-muted-foreground">
                              {uso.get(t.id) ?? 0}{" "}
                              {(uso.get(t.id) ?? 0) === 1 ? "peça" : "peças"}
                            </span>
                            {editavel && (
                              <FormAcao acao={arquivarTema}>
                                <input
                                  type="hidden"
                                  name="cliente_id"
                                  value={cliente.id}
                                />
                                <input type="hidden" name="id" value={t.id} />
                                <button
                                  type="submit"
                                  aria-label={`Remover o tema ${t.nome}`}
                                  className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </FormAcao>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>

              {editavel && (
                <FormAcao
                  acao={criarTema}
                  limparAoSalvar
                  mostrarOk
                  className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
                >
                  <input type="hidden" name="cliente_id" value={cliente.id} />
                  <input type="hidden" name="planejamento_id" value={p.id} />
                  <div className="flex min-w-40 flex-1 flex-col gap-1">
                    <label htmlFor={`f-${p.id}`} className={campoRotulo}>
                      Frente
                    </label>
                    <Input
                      id={`f-${p.id}`}
                      name="frente"
                      list="frentes-sugeridas"
                      required
                      maxLength={60}
                      placeholder="Educativo"
                      className="h-9"
                    />
                  </div>
                  <div className="flex min-w-48 flex-[2] flex-col gap-1">
                    <label htmlFor={`n-${p.id}`} className={campoRotulo}>
                      Tema
                    </label>
                    <Input
                      id={`n-${p.id}`}
                      name="nome"
                      required
                      maxLength={120}
                      placeholder="Ex.: 1º trimestre: lançamento"
                      className="h-9"
                    />
                  </div>
                  <div className="flex w-28 flex-col gap-1">
                    <label htmlFor={`c-${p.id}`} className={campoRotulo}>
                      Cor
                    </label>
                    <select
                      id={`c-${p.id}`}
                      name="cor"
                      className={cn(seletor, "h-9")}
                      defaultValue={CORES_TEMA[0]}
                    >
                      {CORES_TEMA.map((c, i) => (
                        <option key={c} value={c} style={{ color: c }}>
                          ● Cor {i + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                  <BotaoEnviar className="h-9">Adicionar tema</BotaoEnviar>
                </FormAcao>
              )}
            </section>
          );
        })}
      </div>

      {podeEditar && (
        <section
          aria-label="Novo plano"
          className="rounded-xl border bg-card p-5"
        >
          <h2 className="mb-3 text-base font-semibold">Novo plano</h2>
          <FormAcao
            acao={criarPlano}
            limparAoSalvar
            mostrarOk
            className="flex flex-wrap items-start gap-x-3 gap-y-2"
          >
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <div className="flex w-36 flex-col gap-1">
              <label htmlFor="np-nivel" className={campoRotulo}>
                Nível
              </label>
              <select
                id="np-nivel"
                name="nivel"
                defaultValue="mensal"
                className={cn(seletor, "h-9")}
              >
                {(Object.keys(NIVEIS) as Nivel[]).map((n) => (
                  <option key={n} value={n}>
                    {NIVEIS[n]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex w-24 flex-col gap-1">
              <label htmlFor="np-ano" className={campoRotulo}>
                Ano
              </label>
              <Input
                id="np-ano"
                name="ano"
                type="number"
                min={2020}
                max={2100}
                defaultValue={ano}
                required
                className="h-9"
              />
            </div>
            <div className="flex w-44 flex-col gap-1">
              <label htmlFor="np-parte" className={campoRotulo}>
                Semestre ou mês
              </label>
              <select
                id="np-parte"
                name="parte"
                defaultValue={Number(hoje.slice(5, 7))}
                className={cn(seletor, "h-9")}
              >
                <optgroup label="Semestral">
                  <option value="1">1º semestre</option>
                  <option value="2">2º semestre</option>
                </optgroup>
                <optgroup label="Mensal">
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {nomeDoMesPlano(i + 1)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div className="flex min-w-48 flex-[2] flex-col gap-1">
              <label htmlFor="np-titulo" className={campoRotulo}>
                Título
              </label>
              <Input
                id="np-titulo"
                name="titulo"
                required
                maxLength={120}
                placeholder="Ex.: Campanha de lançamento"
                className="h-9"
              />
            </div>
            <p className="basis-full text-[11px] text-muted-foreground">
              O campo “Semestre ou mês” vale só nos níveis semestral e mensal.
            </p>
            <div className="flex basis-full flex-col gap-1">
              <label htmlFor="np-diretriz" className={campoRotulo}>
                Diretriz (opcional)
              </label>
              <textarea
                id="np-diretriz"
                name="diretriz"
                maxLength={4000}
                rows={2}
                className="rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
              />
            </div>
            <BotaoEnviar className="h-9">Criar plano</BotaoEnviar>
          </FormAcao>
          <datalist id="frentes-sugeridas">
            {FRENTES_SUGERIDAS.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </section>
      )}
    </>
  );
}
