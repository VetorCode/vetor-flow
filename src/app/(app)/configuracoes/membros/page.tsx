import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { origemDoSite } from "@/lib/site";
import { temPermissao } from "@/lib/permissoes";
import { iniciais } from "@/lib/texto";
import {
  adicionarCargoExtra,
  alternarMembro,
  excluirMembro,
  cancelarConvite,
  mudarCargoMembro,
  reenviarConvite,
  removerCargoExtra,
} from "../actions";
import { seletor } from "@/lib/estilos";
import { cn } from "@/lib/utils";
import { textoUltimoAcesso } from "@/lib/ultimo-acesso";
import { ConviteForm } from "./convite-form";
import { CopiarLink } from "./copiar-link";

export const metadata: Metadata = { title: "Membros" };

type Cargo = {
  id: string;
  nome: string;
  tipo: "equipe" | "cliente";
  chave: string | null;
};

/** Convite vencido? (página dinâmica: lida a cada requisição) */
function expirou(iso: string) {
  return new Date(iso).getTime() < Date.now();
}

export default async function MembrosPage() {
  const { ativo, pessoa } = await obterSessao();
  if (!ativo) return null;
  const agencia = ativo.agencia.id;
  const podeGerir = temPermissao(ativo.cargo.permissoes, "membros.gerenciar");
  const souDono = ativo.cargo.chave === "dono";

  const supabase = await criarClienteServidor();
  const [
    { data: membros },
    { data: cargos },
    { data: convites },
    { data: clientes },
    { data: extras },
  ] = await Promise.all([
    supabase
      .from("membros")
      .select("id, pessoa_id, cargo_id, ativo")
      .eq("agencia_id", agencia)
      .is("excluido_em", null),
    supabase
      .from("cargos")
      .select("id, nome, tipo, chave")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome"),
    podeGerir
      ? supabase
          .from("convites")
          .select("id, email, cargo_id, expira_em")
          .eq("agencia_id", agencia)
          .is("aceito_em", null)
          .is("excluido_em", null)
          .order("criado_em", { ascending: false })
      : Promise.resolve({
          data: [] as {
            id: string;
            email: string;
            cargo_id: string;
            expira_em: string;
          }[],
        }),
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("agencia_id", agencia)
      .is("excluido_em", null)
      .order("nome"),
    supabase
      .from("membros_cargos")
      .select("id, membro_id, cargo_id")
      .eq("agencia_id", agencia)
      .is("excluido_em", null),
  ]);
  // último login de cada pessoa (só dono e gestão têm permissão; para os demais, a lista vem vazia)
  const { data: acessos } = await supabase.rpc("ultimo_acesso_membros");
  const ultimoAcesso = new Map(
    (
      (acessos ?? []) as { pessoa_id: string; ultimo_acesso: string | null }[]
    ).map((a) => [a.pessoa_id, a.ultimo_acesso]),
  );
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome, email")
    .in(
      "id",
      (membros ?? []).map((m) => m.pessoa_id),
    );

  const listaCargos = (cargos ?? []) as Cargo[];
  const nomeCargo = (id: string) => listaCargos.find((c) => c.id === id);
  const origem = await origemDoSite();

  const linhas = (membros ?? [])
    .map((m) => {
      const cargo = nomeCargo(m.cargo_id);
      const doMembro = (extras ?? []).filter((e) => e.membro_id === m.id);
      return {
        ...m,
        pessoa: pessoas?.find((p) => p.id === m.pessoa_id),
        cargo,
        extras: doMembro,
        // cargo extra: do mesmo tipo do principal, nunca Dono, e que a pessoa ainda não tenha
        disponiveis: listaCargos.filter(
          (c) =>
            c.tipo === cargo?.tipo &&
            c.chave !== "dono" &&
            c.id !== m.cargo_id &&
            !doMembro.some((e) => e.cargo_id === c.id),
        ),
      };
    })
    .sort(
      (a, b) =>
        Number(b.ativo) - Number(a.ativo) ||
        (a.pessoa?.nome ?? "").localeCompare(b.pessoa?.nome ?? "", "pt-BR"),
    );

  return (
    <>
      {podeGerir && (
        <section
          aria-labelledby="t-convidar"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-convidar" className="mb-1 text-base font-semibold">
            Convidar pessoa
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            A pessoa recebe um e-mail com o link do convite. Você também pode
            copiar o link e mandar pelo WhatsApp.
          </p>
          <ConviteForm
            cargos={listaCargos}
            clientes={clientes ?? []}
            souDono={souDono}
          />
        </section>
      )}

      {podeGerir && (convites?.length ?? 0) > 0 && (
        <section
          aria-labelledby="t-pendentes"
          className="overflow-hidden rounded-xl border bg-card"
        >
          <h2
            id="t-pendentes"
            className="border-b px-5 py-3.5 text-base font-semibold"
          >
            Convites pendentes
          </h2>
          <ul>
            {convites!.map((cv) => {
              const expirado = expirou(cv.expira_em);
              return (
                <li
                  key={cv.id}
                  className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{cv.email}</div>
                    <div className="text-xs text-muted-foreground">
                      {nomeCargo(cv.cargo_id)?.nome} ·{" "}
                      {expirado ? (
                        <span className="text-destructive">expirado</span>
                      ) : (
                        `vale até ${new Date(cv.expira_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
                      )}
                    </div>
                  </div>
                  {!expirado && (
                    <CopiarLink link={`${origem}/convite/${cv.id}`} compacto />
                  )}
                  {!expirado && (
                    <FormAcao
                      acao={reenviarConvite}
                      mostrarOk
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="id" value={cv.id} />
                      <BotaoEnviar variante="outline">
                        Reenviar e-mail
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                  <FormAcao
                    acao={cancelarConvite}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="id" value={cv.id} />
                    <BotaoEnviar variante="ghost">Cancelar</BotaoEnviar>
                  </FormAcao>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section
        aria-labelledby="t-membros"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <h2
          id="t-membros"
          className="border-b px-5 py-3.5 text-base font-semibold"
        >
          Membros ({linhas.filter((l) => l.ativo).length} ativos)
        </h2>
        <ul>
          {linhas.map((l) => {
            const ehVoce = l.pessoa_id === pessoa.id;
            const ehDono = l.cargo?.chave === "dono";
            const editavel = podeGerir && !ehVoce && (!ehDono || souDono);
            return (
              <li
                key={l.id}
                className={`flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0 ${l.ativo ? "" : "opacity-60"}`}
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                  {iniciais(l.pessoa?.nome ?? "")}
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="font-medium">
                    {l.pessoa?.nome}{" "}
                    {ehVoce && (
                      <span className="text-xs font-normal text-muted-foreground">
                        (você)
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {l.pessoa?.email}
                  </div>
                  {ultimoAcesso.has(l.pessoa_id) && (
                    <div className="text-xs text-muted-foreground">
                      {textoUltimoAcesso(ultimoAcesso.get(l.pessoa_id) ?? null)}
                    </div>
                  )}
                </div>

                {editavel && l.ativo ? (
                  <FormAcao
                    acao={mudarCargoMembro}
                    className="flex shrink-0 flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="membro_id" value={l.id} />
                    <label className="sr-only" htmlFor={`cargo-${l.id}`}>
                      Cargo de {l.pessoa?.nome}
                    </label>
                    <select
                      id={`cargo-${l.id}`}
                      name="cargo_id"
                      defaultValue={l.cargo_id}
                      className={cn(seletor, "h-9 w-48")}
                    >
                      {listaCargos
                        .filter(
                          (c) =>
                            c.tipo === l.cargo?.tipo &&
                            (c.chave !== "dono" || souDono),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nome}
                          </option>
                        ))}
                    </select>
                    <BotaoEnviar variante="outline">Salvar</BotaoEnviar>
                  </FormAcao>
                ) : (
                  <span className="text-sm text-secondary-foreground">
                    {l.cargo?.nome}
                  </span>
                )}

                {!l.ativo && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs">
                    Desativado
                  </span>
                )}
                {l.ativo && (l.extras.length > 0 || (editavel && !ehDono)) && (
                  <div className="flex basis-full flex-wrap items-center gap-2 pl-12 text-xs">
                    <span className="text-muted-foreground">
                      Cargos extras:
                    </span>
                    {l.extras.length === 0 && (
                      <span className="text-muted-foreground">nenhum</span>
                    )}
                    {l.extras.map((e) => (
                      <span
                        key={e.id}
                        className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium"
                      >
                        {nomeCargo(e.cargo_id)?.nome}
                        {editavel && (
                          <FormAcao
                            acao={removerCargoExtra}
                            className="inline-flex"
                          >
                            <input type="hidden" name="id" value={e.id} />
                            <button
                              type="submit"
                              aria-label={`Tirar o cargo ${nomeCargo(e.cargo_id)?.nome} de ${l.pessoa?.nome}`}
                              title="Tirar este cargo"
                              className="rounded-full px-1 text-muted-foreground hover:bg-background hover:text-destructive"
                            >
                              ×
                            </button>
                          </FormAcao>
                        )}
                      </span>
                    ))}
                    {editavel && !ehDono && l.disponiveis.length > 0 && (
                      <FormAcao
                        acao={adicionarCargoExtra}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input type="hidden" name="membro_id" value={l.id} />
                        <label className="sr-only" htmlFor={`extra-${l.id}`}>
                          Adicionar cargo a {l.pessoa?.nome}
                        </label>
                        <select
                          id={`extra-${l.id}`}
                          name="cargo_id"
                          defaultValue=""
                          required
                          className={cn(seletor, "h-8 w-44 text-xs")}
                        >
                          <option value="" disabled>
                            Adicionar cargo…
                          </option>
                          {l.disponiveis.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                        <BotaoEnviar variante="outline">Adicionar</BotaoEnviar>
                      </FormAcao>
                    )}
                  </div>
                )}
                {editavel && (
                  <FormAcao
                    acao={alternarMembro}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="membro_id" value={l.id} />
                    <input
                      type="hidden"
                      name="ativo"
                      value={String(!l.ativo)}
                    />
                    <BotaoEnviar variante="ghost">
                      {l.ativo ? "Desativar" : "Reativar"}
                    </BotaoEnviar>
                  </FormAcao>
                )}
                {editavel && !l.ativo && souDono && !ehDono && (
                  <FormAcao
                    acao={excluirMembro}
                    confirmar={`Excluir ${l.pessoa?.nome ?? "este usuário"}? Ele sai da lista e da equipe dos clientes, e as tarefas abertas ficam sem responsável.`}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="membro_id" value={l.id} />
                    <BotaoEnviar variante="ghost">Excluir</BotaoEnviar>
                  </FormAcao>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
