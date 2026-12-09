import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { origemDoSite } from "@/lib/site";
import { PERMISSOES_CONTATO } from "@/lib/clientes";
import { iniciais } from "@/lib/texto";
import { CopiarLink } from "@/app/(app)/configuracoes/membros/copiar-link";
import {
  reenviarConvite,
  cancelarConvite,
} from "@/app/(app)/configuracoes/actions";
import { removerAcesso, salvarAcesso } from "../../actions";
import { carregarCliente } from "../../dados";
import { ConvidarContato } from "./convidar-contato";

export const metadata: Metadata = { title: "Acesso ao portal" };

type Acesso = {
  id: string;
  pessoa_id: string;
  pode_solicitar: boolean;
  pode_comentar: boolean;
  pode_aprovar: boolean;
  pode_ver_contrato: boolean;
  pode_ver_resultados: boolean;
};

export default async function AcessosPage({
  params,
}: PageProps<"/clientes/[id]/acessos">) {
  const { id } = await params;
  const { cliente, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const [{ data: acessos }, { data: convites }, { data: contatos }] =
    await Promise.all([
      supabase
        .from("acessos_cliente")
        .select(
          "id, pessoa_id, pode_solicitar, pode_comentar, pode_aprovar, pode_ver_contrato, pode_ver_resultados",
        )
        .eq("cliente_id", cliente.id)
        .is("excluido_em", null),
      podeEditar
        ? supabase
            .from("convites")
            .select("id, email, expira_em")
            .eq("cliente_id", cliente.id)
            .is("aceito_em", null)
            .is("excluido_em", null)
            .order("criado_em", { ascending: false })
        : Promise.resolve({
            data: [] as { id: string; email: string; expira_em: string }[],
          }),
      supabase
        .from("contatos")
        .select("email")
        .eq("cliente_id", cliente.id)
        .is("excluido_em", null)
        .not("email", "is", null),
    ]);
  const lista = (acessos ?? []) as Acesso[];
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome, email")
    .in(
      "id",
      lista.map((a) => a.pessoa_id),
    );
  const origem = await origemDoSite();
  const agora = new Date().toISOString();

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Contatos com login no portal do cliente. Cada um vê só este cliente e
        faz só o que estiver marcado.
      </p>

      {podeEditar && (
        <section
          aria-labelledby="t-convidar"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-convidar" className="mb-1 text-base font-semibold">
            Convidar contato
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            A pessoa recebe um e-mail com o link de acesso.
          </p>
          <ConvidarContato
            clienteId={cliente.id}
            sugestoes={(contatos ?? []).map((c) => c.email as string)}
          />
        </section>
      )}

      {(convites?.length ?? 0) > 0 && (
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
              const vencido = cv.expira_em < agora;
              return (
                <li
                  key={cv.id}
                  className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{cv.email}</div>
                    <div className="text-xs text-muted-foreground">
                      {vencido ? (
                        <span className="text-destructive">vencido</span>
                      ) : (
                        `vale até ${new Date(cv.expira_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
                      )}
                    </div>
                  </div>
                  {!vencido && (
                    <CopiarLink link={`${origem}/convite/${cv.id}`} compacto />
                  )}
                  {!vencido && (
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
        aria-labelledby="t-acessos"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <h2
          id="t-acessos"
          className="border-b px-5 py-3.5 text-base font-semibold"
        >
          Com acesso ({lista.length})
        </h2>
        <ul>
          {lista.map((a) => {
            const p = pessoas?.find((x) => x.id === a.pessoa_id);
            return (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                  {iniciais(p?.nome ?? "")}
                </div>
                <div className="min-w-0 basis-48">
                  <div className="font-medium">{p?.nome}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {p?.email}
                  </div>
                </div>
                <FormAcao
                  acao={salvarAcesso}
                  mostrarOk
                  className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2"
                >
                  <input type="hidden" name="cliente_id" value={cliente.id} />
                  <input type="hidden" name="id" value={a.id} />
                  <fieldset
                    disabled={!podeEditar}
                    className="flex flex-wrap gap-x-4 gap-y-2"
                  >
                    <legend className="sr-only">Permissões de {p?.nome}</legend>
                    {PERMISSOES_CONTATO.map(([nome, rotulo]) => (
                      <label
                        key={nome}
                        className="flex items-center gap-1.5 text-sm"
                      >
                        <input
                          type="checkbox"
                          name={nome}
                          defaultChecked={a[nome]}
                          className="size-4 accent-[var(--primary)]"
                        />
                        {rotulo}
                      </label>
                    ))}
                  </fieldset>
                  {podeEditar && (
                    <BotaoEnviar variante="outline">Salvar</BotaoEnviar>
                  )}
                </FormAcao>
                {podeEditar && (
                  <FormAcao acao={removerAcesso}>
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={a.id} />
                    <BotaoEnviar variante="ghost">Remover acesso</BotaoEnviar>
                  </FormAcao>
                )}
              </li>
            );
          })}
          {!lista.length && (
            <li className="px-5 py-6 text-sm text-muted-foreground">
              Ninguém deste cliente tem acesso ao portal ainda.
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
