import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Permissao } from "@/lib/permissoes";

export type Vinculo = {
  agencia: { id: string; nome: string; slug: string };
  cargo: { id: string; nome: string; tipo: "equipe" | "cliente"; chave: string | null; permissoes: Permissao[] };
};

export type Sessao = {
  pessoa: { id: string; nome: string; email: string; avatarUrl: string | null };
  /** A pessoa já foi perguntada sobre nome, CPF, WhatsApp e foto (preencheu ou deixou para depois). */
  perfilCompleto: boolean;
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

  const agenciaAtiva = typeof claims.agencia_id === "string" ? claims.agencia_id : null;

  const [{ data: pessoa }, { data: membros }, { data: dados }] = await Promise.all([
    supabase.from("pessoas").select("id, nome, email, avatar_url").eq("id", claims.sub).single(),
    supabase.from("membros").select("agencia_id, cargo_id").eq("pessoa_id", claims.sub).eq("ativo", true),
    supabase.from("pessoas_dados").select("perfil_completo_em").eq("pessoa_id", claims.sub).maybeSingle(),
  ]);

  // foto no bucket privado: link assinado por 1 hora
  const caminhoFoto = (pessoa?.avatar_url as string | null) ?? null;
  const avatarUrl = caminhoFoto
    ? ((await supabase.storage.from("avatares").createSignedUrl(caminhoFoto, 3600)).data?.signedUrl ?? null)
    : null;

  const agenciaIds = (membros ?? []).map((m) => m.agencia_id as string);
  const cargoIds = (membros ?? []).map((m) => m.cargo_id as string);

  const [{ data: agencias }, { data: cargos }] = await Promise.all([
    agenciaIds.length
      ? supabase.from("agencias").select("id, nome, slug").in("id", agenciaIds)
      : Promise.resolve({ data: [] as { id: string; nome: string; slug: string }[] }),
    cargoIds.length
      ? supabase.from("cargos").select("id, nome, tipo, chave, permissoes").in("id", cargoIds)
      : Promise.resolve({ data: [] as Vinculo["cargo"][] }),
  ]);

  const vinculos: Vinculo[] = (membros ?? []).flatMap((m) => {
    const agencia = agencias?.find((a) => a.id === m.agencia_id);
    const cargo = cargos?.find((c) => c.id === m.cargo_id) as Vinculo["cargo"] | undefined;
    return agencia && cargo ? [{ agencia, cargo }] : [];
  });
  vinculos.sort((a, b) => a.agencia.nome.localeCompare(b.agencia.nome, "pt-BR"));

  return {
    pessoa: {
      id: claims.sub,
      nome: (pessoa?.nome as string) || (claims.email as string) || "",
      email: (pessoa?.email as string) ?? (claims.email as string) ?? "",
      avatarUrl,
    },
    perfilCompleto: Boolean(dados?.perfil_completo_em),
    vinculos,
    ativo: vinculos.find((v) => v.agencia.id === agenciaAtiva) ?? null,
  };
});
