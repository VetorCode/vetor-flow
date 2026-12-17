import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import type { StatusCliente } from "@/lib/clientes";

export type Cliente = {
  id: string;
  nome: string;
  codigo: string | null;
  segmento: string | null;
  status: StatusCliente;
  responsavel_id: string | null;
  site: string | null;
  localizacao: string | null;
  redes: Record<string, string | null>;
  rodadas_ajuste: number;
  aprovador_final: string | null;
  cobra_rodada_extra: boolean;
};

/** Equipe da agência ativa (para escolher responsável), com nome. */
export const carregarEquipe = cache(async (agencia: string) => {
  const supabase = await criarClienteServidor();
  const { data: membros } = await supabase
    .from("membros")
    .select("id, pessoa_id, cargo_id, ativo")
    .eq("agencia_id", agencia)
    .eq("ativo", true)
    .is("excluido_em", null);
  const { data: cargos } = await supabase
    .from("cargos")
    .select("id, tipo")
    .eq("agencia_id", agencia);
  const equipe = (membros ?? []).filter(
    (m) => cargos?.find((c) => c.id === m.cargo_id)?.tipo === "equipe",
  );
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome, email")
    .in(
      "id",
      equipe.map((m) => m.pessoa_id),
    );
  return equipe
    .map((m) => ({
      membro_id: m.id as string,
      nome: (pessoas?.find((p) => p.id === m.pessoa_id)?.nome as string) ?? "",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
});

export type MembroEquipe = {
  pessoa_id: string;
  nome: string;
  cargo_id: string;
  /** Todos os cargos da pessoa (o principal primeiro). */
  cargo_ids: string[];
  /** Nomes dos cargos, "Designer + Atendimento". */
  cargo: string;
  /** Tem a permissão clientes.ver_todos: enxerga todos os clientes. */
  ve_todos: boolean;
};

/** Pessoas da equipe da agência ativa, com cargo e se enxergam todos os clientes. */
export const carregarMembrosEquipe = cache(
  async (agencia: string): Promise<MembroEquipe[]> => {
    const supabase = await criarClienteServidor();
    const [{ data: membros }, { data: cargos }, { data: extras }] =
      await Promise.all([
        supabase
          .from("membros")
          .select("id, pessoa_id, cargo_id")
          .eq("agencia_id", agencia)
          .eq("ativo", true)
          .is("excluido_em", null),
        supabase
          .from("cargos")
          .select("id, nome, tipo, permissoes")
          .eq("agencia_id", agencia)
          .eq("tipo", "equipe")
          .is("excluido_em", null),
        supabase
          .from("membros_cargos")
          .select("membro_id, cargo_id")
          .eq("agencia_id", agencia)
          .is("excluido_em", null),
      ]);
    const doTime = (membros ?? []).filter((m) =>
      cargos?.some((c) => c.id === m.cargo_id),
    );
    const { data: pessoas } = doTime.length
      ? await supabase
          .from("pessoas")
          .select("id, nome")
          .in(
            "id",
            doTime.map((m) => m.pessoa_id),
          )
      : { data: [] };
    return doTime
      .map((m) => {
        const ids = [
          m.cargo_id as string,
          ...(extras ?? [])
            .filter((e) => e.membro_id === m.id)
            .map((e) => e.cargo_id as string),
        ];
        const doMembro = ids
          .map((id) => cargos!.find((c) => c.id === id))
          .filter((c) => c !== undefined);
        return {
          pessoa_id: m.pessoa_id as string,
          nome:
            (pessoas?.find((p) => p.id === m.pessoa_id)?.nome as string) ||
            "Sem nome",
          cargo_id: m.cargo_id as string,
          cargo_ids: doMembro.map((c) => c.id as string),
          cargo: doMembro.map((c) => c.nome as string).join(" + "),
          ve_todos: doMembro.some((c) =>
            (c.permissoes as string[]).includes("clientes.ver_todos"),
          ),
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  },
);

/** Cliente da ficha + o que a pessoa logada pode fazer nele. Só para a equipe. */
export const carregarCliente = cache(async (id: string) => {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();
  const supabase = await criarClienteServidor();
  const campos = "id, nome, codigo, segmento, status, responsavel_id, site, redes, rodadas_ajuste, cobra_rodada_extra, aprovador_final";
  const buscar = (selecao: string) => supabase
    .from("clientes")
    .select(selecao)
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle()
    .overrideTypes<Cliente, { merge: false }>();
  const resultado = await buscar(`${campos}, localizacao`);
  const localizacaoDisponivel = resultado.error?.code !== "42703";
  const { data } = localizacaoDisponivel ? resultado : await buscar(campos);
  if (!data) notFound();
  return {
    cliente: { ...data, localizacao: data.localizacao ?? null },
    localizacaoDisponivel,
    agencia: ativo.agencia.id,
    podeEditar: temPermissao(ativo.cargo.permissoes, "clientes.editar"),
    podeVerContratos: temPermissao(ativo.cargo.permissoes, "contratos.ver"),
    podeEditarContratos: temPermissao(
      ativo.cargo.permissoes,
      "contratos.editar",
    ),
    podeAutorizarExcedente: temPermissao(
      ativo.cargo.permissoes,
      "excedente.autorizar",
    ),
    podeVerHistorico:
      temPermissao(ativo.cargo.permissoes, "membros.gerenciar") ||
      temPermissao(ativo.cargo.permissoes, "relatorios.ver"),
  };
});
