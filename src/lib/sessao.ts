import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Permissao } from "@/lib/permissoes";
import { VERSAO_TERMO } from "@/lib/termo";

export type Vinculo = {
  agencia: { id: string; nome: string; slug: string; status: string };
  /** Cargo principal (id, tipo, chave); nome e permissões somam todos os cargos da pessoa. */
  cargo: {
    id: string;
    nome: string;
    tipo: "equipe" | "cliente";
    chave: string | null;
    permissoes: Permissao[];
  };
  /** Todos os cargos da pessoa na agência: o principal e os extras. */
  cargoIds: string[];
};

export type Sessao = {
  pessoa: { id: string; nome: string; email: string; avatarUrl: string | null };
  /** A pessoa já foi perguntada sobre nome, CPF, WhatsApp e foto (preencheu ou deixou para depois). */
  perfilCompleto: boolean;
  /** A pessoa já aceitou a versão atual do termo de uso e da política de privacidade. */
  termoAceito: boolean;
  /** Administra a plataforma (lista e suspende agências). Não é o mesmo que ser dono de uma agência. */
  adminPlataforma: boolean;
  vinculos: Vinculo[];
  /** Vínculo da agência ativa do token. Nulo se a pessoa ainda não tem agência. */
  ativo: Vinculo | null;
};

/**
 * Camada de acesso à sessão: lê o token, a pessoa e seus vínculos.
 * Tudo passa pelo RLS com o token do usuário. Use em Server Components e Actions.
 * Deduplicada por requisição.
 */
export const obterSessao = cache(async (): Promise<Sessao> => {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const agenciaAtiva =
    typeof claims.agencia_id === "string" ? claims.agencia_id : null;

  const [
    { data: pessoa },
    { data: membros },
    { data: dados },
    { data: aceite },
    { data: admin },
  ] = await Promise.all([
    supabase
      .from("pessoas")
      .select("id, nome, email, avatar_url")
      .eq("id", claims.sub)
      .single(),
    supabase
      .from("membros")
      .select("id, agencia_id, cargo_id")
      .eq("pessoa_id", claims.sub)
      .eq("ativo", true),
    supabase
      .from("pessoas_dados")
      .select("perfil_completo_em")
      .eq("pessoa_id", claims.sub)
      .maybeSingle(),
    supabase
      .from("aceites_termos")
      .select("id")
      .eq("pessoa_id", claims.sub)
      .eq("versao", VERSAO_TERMO)
      .maybeSingle(),
    supabase.rpc("sou_admin_plataforma"),
  ]);

  // foto no bucket privado (link assinado por 1 hora) e cargos extras: uma busca não espera a outra
  const caminhoFoto = (pessoa?.avatar_url as string | null) ?? null;
  const agenciaIds = (membros ?? []).map((m) => m.agencia_id as string);
  const membroIds = (membros ?? []).map((m) => m.id as string);
  const [avatarUrl, { data: extras }] = await Promise.all([
    caminhoFoto
      ? supabase.storage
          .from("avatares")
          .createSignedUrl(caminhoFoto, 3600)
          .then((r) => r.data?.signedUrl ?? null)
      : Promise.resolve<string | null>(null),
    membroIds.length
      ? supabase
          .from("membros_cargos")
          .select("membro_id, cargo_id")
          .in("membro_id", membroIds)
          .is("excluido_em", null)
      : Promise.resolve({
          data: [] as { membro_id: string; cargo_id: string }[],
        }),
  ]);
  const cargoIds = [
    ...new Set([
      ...(membros ?? []).map((m) => m.cargo_id as string),
      ...(extras ?? []).map((e) => e.cargo_id as string),
    ]),
  ];

  const [{ data: agencias }, { data: cargos }] = await Promise.all([
    agenciaIds.length
      ? supabase
          .from("agencias")
          .select("id, nome, slug, status")
          .in("id", agenciaIds)
      : Promise.resolve({
          data: [] as {
            id: string;
            nome: string;
            slug: string;
            status: string;
          }[],
        }),
    cargoIds.length
      ? supabase
          .from("cargos")
          .select("id, nome, tipo, chave, permissoes")
          .in("id", cargoIds)
      : Promise.resolve({ data: [] as Vinculo["cargo"][] }),
  ]);

  const vinculos: Vinculo[] = (membros ?? []).flatMap((m) => {
    const agencia = agencias?.find((a) => a.id === m.agencia_id);
    const principal = cargos?.find((c) => c.id === m.cargo_id) as
      Vinculo["cargo"] | undefined;
    if (!agencia || !principal) return [];
    const doMembro = (extras ?? [])
      .filter((e) => e.membro_id === m.id)
      .map(
        (e) =>
          cargos?.find((c) => c.id === e.cargo_id) as
            Vinculo["cargo"] | undefined,
      )
      .filter((c): c is Vinculo["cargo"] => Boolean(c));
    const todos = [principal, ...doMembro];
    return [
      {
        agencia,
        cargo: {
          ...principal,
          nome: todos.map((c) => c.nome).join(" + "),
          permissoes: [
            ...new Set(todos.flatMap((c) => c.permissoes)),
          ] as Permissao[],
        },
        cargoIds: todos.map((c) => c.id),
      },
    ];
  });
  vinculos.sort((a, b) =>
    a.agencia.nome.localeCompare(b.agencia.nome, "pt-BR"),
  );

  return {
    pessoa: {
      id: claims.sub,
      nome: (pessoa?.nome as string) || (claims.email as string) || "",
      email: (pessoa?.email as string) ?? (claims.email as string) ?? "",
      avatarUrl,
    },
    perfilCompleto: Boolean(dados?.perfil_completo_em),
    termoAceito: Boolean(aceite),
    adminPlataforma: admin === true,
    vinculos,
    ativo: vinculos.find((v) => v.agencia.id === agenciaAtiva) ?? null,
  };
});
