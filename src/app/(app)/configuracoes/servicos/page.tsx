import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import { cn } from "@/lib/utils";
import { ROTULOS_MEDIDA, diasUteis, resumoPrazo } from "@/lib/formatos";
import {
  COR_PADRAO,
  ICONES_SERVICO,
  ROTULOS_ICONE,
  aparenciaDoServico,
} from "@/lib/servicos";
import { salvarFormato, salvarServico } from "../actions";

export const metadata: Metadata = { title: "Serviços e formatos" };

type Servico = {
  id: string;
  nome: string;
  medida: keyof typeof ROTULOS_MEDIDA;
  unidade_id: string | null;
  ordem: number;
  icone: string | null;
  cor: string | null;
};
type Formato = {
  id: string;
  servico_id: string;
  nome: string;
  ativo: boolean;
  ordem: number;
};

/** A chave do ícone que aparece selecionada: a cadastrada, ou a que o nome sugere. */
function chaveIcone(s: Servico) {
  if (s.icone && s.icone in ICONES_SERVICO) return s.icone;
  const { Icone } = aparenciaDoServico(s.nome);
  return (
    Object.entries(ICONES_SERVICO).find(([, c]) => c === Icone)?.[0] ?? "layers"
  );
}

function CamposAparencia({
  idBase,
  icone,
  cor,
}: {
  idBase: string;
  icone: string;
  cor: string;
}) {
  return (
    <>
      <label className="sr-only" htmlFor={`${idBase}-icone`}>
        Ícone
      </label>
      <select
        id={`${idBase}-icone`}
        name="icone"
        defaultValue={icone}
        className={cn(seletor, "h-9 w-48")}
      >
        {Object.entries(ROTULOS_ICONE).map(([v, r]) => (
          <option key={v} value={v}>
            {r}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor={`${idBase}-cor`}>
        Cor
      </label>
      <input
        id={`${idBase}-cor`}
        name="cor"
        type="color"
        defaultValue={cor}
        className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
      />
    </>
  );
}

export default async function ServicosPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const agencia = ativo.agencia.id;
  const podeEditar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );

  const supabase = await criarClienteServidor();
  const [
    { data: servicos },
    { data: formatos },
    { data: tarefas },
    { data: unidades },
  ] = await Promise.all([
    supabase
      .from("servicos")
      .select("id, nome, medida, unidade_id, ordem, icone, cor")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("ordem")
      .order("nome"),
    supabase
      .from("formatos")
      .select("id, servico_id, nome, ativo, ordem")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("ordem")
      .order("nome"),
    supabase
      .from("formato_tarefas")
      .select("formato_id, dias, pos_publicacao")
      .eq("agencia_id", agencia)
      .is("excluido_em", null),
    supabase
      .from("unidades")
      .select("id, nome")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome"),
  ]);

  const tarefasDe = (f: string) =>
    (tarefas ?? []).filter((t) => t.formato_id === f);
  const nomeUnidade = (id: string | null) =>
    unidades?.find((u) => u.id === id)?.nome;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Cada formato tem as suas tarefas, com quem faz e quantos dias úteis
        leva. É daí que saem os prazos das peças.
      </p>

      {((servicos ?? []) as Servico[]).map((s) => {
        const lista = ((formatos ?? []) as Formato[]).filter(
          (f) => f.servico_id === s.id,
        );
        return (
          <section
            key={s.id}
            aria-label={s.nome}
            className="overflow-hidden rounded-xl border bg-card"
          >
            <div className="border-b px-5 py-3.5">
              {podeEditar ? (
                <FormAcao
                  acao={salvarServico}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="id" value={s.id} />
                  <label className="sr-only" htmlFor={`servico-${s.id}`}>
                    Nome do serviço
                  </label>
                  <Input
                    id={`servico-${s.id}`}
                    name="nome"
                    defaultValue={s.nome}
                    className="h-9 w-56 font-semibold"
                  />
                  <label className="sr-only" htmlFor={`medida-${s.id}`}>
                    Medida
                  </label>
                  <select
                    id={`medida-${s.id}`}
                    name="medida"
                    defaultValue={s.medida}
                    className={cn(seletor, "h-9 w-36")}
                  >
                    {Object.entries(ROTULOS_MEDIDA).map(([v, r]) => (
                      <option key={v} value={v}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={`unidade-${s.id}`}>
                    Unidade
                  </label>
                  <select
                    id={`unidade-${s.id}`}
                    name="unidade_id"
                    defaultValue={s.unidade_id ?? ""}
                    className={cn(seletor, "h-9 w-40")}
                  >
                    <option value="">Sem unidade</option>
                    {(unidades ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nome}
                      </option>
                    ))}
                  </select>
                  <CamposAparencia
                    idBase={`servico-${s.id}`}
                    icone={chaveIcone(s)}
                    cor={aparenciaDoServico(s.nome, s.icone, s.cor).cor}
                  />
                  <BotaoEnviar variante="outline">Salvar</BotaoEnviar>
                </FormAcao>
              ) : (
                <h2 className="text-base font-semibold">
                  {s.nome}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {ROTULOS_MEDIDA[s.medida]}
                    {nomeUnidade(s.unidade_id) &&
                      ` · ${nomeUnidade(s.unidade_id)}`}
                  </span>
                </h2>
              )}
            </div>

            <ul>
              {lista.map((f) => {
                const t = tarefasDe(f.id);
                const { antes, depois } = resumoPrazo(t);
                return (
                  <li key={f.id} className="border-b last:border-0">
                    <Link
                      href={`/configuracoes/formatos/${f.id}`}
                      className="flex items-center gap-3 px-5 py-3 hover:bg-muted/50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">
                          {f.nome}
                          {!f.ativo && (
                            <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-normal">
                              inativo
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t.length} {t.length === 1 ? "tarefa" : "tarefas"} ·{" "}
                          {diasUteis(antes)} até a publicação
                          {depois > 0 && ` · ${diasUteis(depois)} depois`}
                        </div>
                      </div>
                      <ChevronRight
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {podeEditar && (
              <FormAcao
                acao={salvarFormato}
                limparAoSalvar
                className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-5 py-3"
              >
                <input type="hidden" name="servico_id" value={s.id} />
                <label className="sr-only" htmlFor={`novo-formato-${s.id}`}>
                  Novo formato em {s.nome}
                </label>
                <Input
                  id={`novo-formato-${s.id}`}
                  name="nome"
                  placeholder={`Novo formato em ${s.nome}`}
                  className="h-9 w-64"
                />
                <BotaoEnviar variante="outline">Adicionar formato</BotaoEnviar>
              </FormAcao>
            )}
          </section>
        );
      })}

      {podeEditar && (
        <section
          aria-labelledby="t-novo-servico"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-novo-servico" className="mb-3 text-base font-semibold">
            Novo serviço
          </h2>
          <FormAcao
            acao={salvarServico}
            limparAoSalvar
            className="flex flex-wrap items-center gap-2"
          >
            <label className="sr-only" htmlFor="novo-servico">
              Nome do serviço
            </label>
            <Input
              id="novo-servico"
              name="nome"
              placeholder="Ex.: Web, Endomarketing"
              className="h-9 w-56"
            />
            <label className="sr-only" htmlFor="novo-servico-medida">
              Medida
            </label>
            <select
              id="novo-servico-medida"
              name="medida"
              defaultValue="peca"
              className={cn(seletor, "h-9 w-36")}
            >
              {Object.entries(ROTULOS_MEDIDA).map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="novo-servico-unidade">
              Unidade
            </label>
            <select
              id="novo-servico-unidade"
              name="unidade_id"
              defaultValue={unidades?.[0]?.id ?? ""}
              className={cn(seletor, "h-9 w-40")}
            >
              <option value="">Sem unidade</option>
              {(unidades ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </select>
            <CamposAparencia
              idBase="novo-servico"
              icone="layers"
              cor={COR_PADRAO}
            />
            <BotaoEnviar>Criar serviço</BotaoEnviar>
          </FormAcao>
        </section>
      )}
    </>
  );
}
