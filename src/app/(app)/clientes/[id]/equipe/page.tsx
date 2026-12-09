import type { Metadata } from "next";
import { AlertTriangle, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { seletor } from "@/lib/estilos";
import { adicionarEquipe, removerEquipe } from "../../actions";
import { carregarCliente, carregarMembrosEquipe } from "../../dados";

export const metadata: Metadata = { title: "Equipe do cliente" };

export default async function EquipeDoClientePage({
  params,
}: PageProps<"/clientes/[id]/equipe">) {
  const { id } = await params;
  const { cliente, agencia, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();

  const [membros, { data: vinculos }, { data: tarefasPadrao }] =
    await Promise.all([
      carregarMembrosEquipe(agencia),
      supabase
        .from("cliente_equipe")
        .select("id, pessoa_id")
        .eq("cliente_id", cliente.id)
        .is("excluido_em", null),
      // cargos que aparecem nas etapas dos formatos
      supabase
        .from("formato_tarefas")
        .select("cargo_id")
        .is("excluido_em", null)
        .not("cargo_id", "is", null),
    ]);

  const naEquipe = (vinculos ?? [])
    .map((v) => ({
      id: v.id as string,
      membro: membros.find((m) => m.pessoa_id === v.pessoa_id),
    }))
    .filter(
      (v): v is { id: string; membro: NonNullable<typeof v.membro> } =>
        !!v.membro,
    );
  const idsNaEquipe = new Set(naEquipe.map((v) => v.membro.pessoa_id));
  const disponiveis = membros.filter(
    (m) => !idsNaEquipe.has(m.pessoa_id) && !m.ve_todos,
  );
  const veemTudo = membros.filter((m) => m.ve_todos);

  // cargos usados nas etapas que ninguém da equipe (nem quem vê todos) ocupa
  const cargosDasEtapas = new Set(
    (tarefasPadrao ?? []).map((t) => t.cargo_id as string),
  );
  const cobertos = new Set(naEquipe.flatMap((v) => v.membro.cargo_ids));
  const nomesCargos = new Map<string, string>();
  const { data: todosCargos } = await supabase
    .from("cargos")
    .select("id, nome")
    .eq("agencia_id", agencia)
    .eq("tipo", "equipe");
  for (const c of todosCargos ?? [])
    nomesCargos.set(c.id as string, c.nome as string);
  const semNinguem = [...cargosDasEtapas]
    .filter((c) => !cobertos.has(c))
    .map((c) => nomesCargos.get(c) ?? "")
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  return (
    <>
      <p className="text-sm text-muted-foreground">
        As pessoas da agência que atendem {cliente.nome}. Quem está aqui enxerga
        este cliente, os pedidos e as tarefas dele. As tarefas de cada peça já
        nascem com a pessoa da equipe que tem o cargo da etapa.
      </p>

      {semNinguem.length > 0 && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            Sem ninguém desses cargos na equipe:{" "}
            <strong>{semNinguem.join(", ")}</strong>. As etapas deles ficam sem
            responsável e só a gestão consegue concluí-las.
          </span>
        </p>
      )}

      <section
        aria-label="Equipe do cliente"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <ul>
          {naEquipe.map(({ id: vinculo, membro }) => (
            <li
              key={vinculo}
              className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0"
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium">{membro.nome}</div>
                <div className="text-xs text-muted-foreground">
                  {membro.cargo}
                </div>
              </div>
              {podeEditar && (
                <FormAcao acao={removerEquipe}>
                  <input type="hidden" name="cliente_id" value={cliente.id} />
                  <input type="hidden" name="id" value={vinculo} />
                  <button
                    type="submit"
                    aria-label={`Tirar ${membro.nome} da equipe`}
                    className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </FormAcao>
              )}
            </li>
          ))}
          {!naEquipe.length && (
            <li className="px-5 py-6 text-sm text-muted-foreground">
              Ninguém na equipe ainda. Só quem vê todos os clientes consegue
              trabalhar neste.
            </li>
          )}
        </ul>
        {podeEditar && (
          <FormAcao
            acao={adicionarEquipe}
            limparAoSalvar
            className="flex flex-wrap items-end gap-2 border-t bg-muted/40 px-5 py-3"
          >
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <div className="flex min-w-56 flex-1 flex-col gap-1">
              <label
                htmlFor="equipe-pessoa"
                className="text-xs text-muted-foreground"
              >
                Adicionar à equipe
              </label>
              <select
                id="equipe-pessoa"
                name="pessoa_id"
                defaultValue=""
                required
                className={`${seletor} h-9`}
              >
                <option value="" disabled>
                  Escolha a pessoa
                </option>
                {disponiveis.map((m) => (
                  <option key={m.pessoa_id} value={m.pessoa_id}>
                    {m.nome} · {m.cargo}
                  </option>
                ))}
              </select>
            </div>
            <BotaoEnviar className="h-9">Adicionar</BotaoEnviar>
          </FormAcao>
        )}
      </section>

      {veemTudo.length > 0 && (
        <section
          aria-label="Quem vê todos os clientes"
          className="rounded-xl border bg-card p-5"
        >
          <h2 className="text-sm font-semibold">
            Também enxergam este cliente
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Estes cargos têm a permissão “Ver todos os clientes”:{" "}
            {veemTudo.map((m) => `${m.nome} (${m.cargo})`).join(", ")}.
          </p>
        </section>
      )}
    </>
  );
}
