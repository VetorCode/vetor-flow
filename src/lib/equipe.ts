import type { SupabaseClient } from "@supabase/supabase-js";

/** Quem aparece na tela Equipe: gente da agência com cargo de equipe, ativa. */
export type PessoaDaEquipe = {
  membroId: string;
  pessoaId: string;
  nome: string;
  email: string;
  telefone: string | null;
  foto: string | null;
  cargo: string;
  cargosExtras: string[];
  gestorId: string | null;
  online: boolean;
  vistoEm: string | null;
};

export type NoDoOrganograma = {
  pessoa: PessoaDaEquipe;
  subordinados: NoDoOrganograma[];
};

/** "Online", "Visto há 12 min", "Visto hoje às 14:05", "Visto ontem" ou "Off-line". */
export function textoPresenca(
  online: boolean,
  vistoEm: string | null,
  agora = new Date(),
): string {
  if (online) return "Online";
  if (!vistoEm) return "Off-line";
  const minutos = Math.floor((agora.getTime() - Date.parse(vistoEm)) / 60_000);
  if (minutos < 1) return "Off-line";
  if (minutos < 60) return `Visto há ${minutos} min`;
  const dia = (d: Date) =>
    d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const dias = Math.round(
    (Date.parse(dia(agora)) - Date.parse(dia(new Date(vistoEm)))) / 86_400_000,
  );
  const hora = new Date(vistoEm).toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  if (dias <= 0) return `Visto hoje às ${hora}`;
  if (dias === 1) return `Visto ontem às ${hora}`;
  return `Visto há ${dias} dias`;
}

/** Árvore do organograma: quem não tem gestor (ou cujo gestor saiu) fica na raiz. */
export function montarArvore(pessoas: PessoaDaEquipe[]): NoDoOrganograma[] {
  const porMembro = new Map(pessoas.map((p) => [p.membroId, p]));
  const filhos = new Map<string, PessoaDaEquipe[]>();
  const raizes: PessoaDaEquipe[] = [];
  for (const p of pessoas) {
    if (p.gestorId && porMembro.has(p.gestorId) && p.gestorId !== p.membroId)
      filhos.set(p.gestorId, [...(filhos.get(p.gestorId) ?? []), p]);
    else raizes.push(p);
  }
  const porNome = (a: PessoaDaEquipe, b: PessoaDaEquipe) =>
    a.nome.localeCompare(b.nome, "pt-BR");
  const visitados = new Set<string>();
  const no = (p: PessoaDaEquipe): NoDoOrganograma => {
    visitados.add(p.membroId);
    return {
      pessoa: p,
      subordinados: (filhos.get(p.membroId) ?? [])
        .filter((f) => !visitados.has(f.membroId))
        .sort(porNome)
        .map(no),
    };
  };
  return raizes.sort(porNome).map(no);
}

/** Linha hierárquica de cima para baixo, terminando na própria pessoa. */
export function linhaHierarquica(
  pessoas: PessoaDaEquipe[],
  membroId: string,
): PessoaDaEquipe[] {
  const porMembro = new Map(pessoas.map((p) => [p.membroId, p]));
  const linha: PessoaDaEquipe[] = [];
  let atual = porMembro.get(membroId);
  while (atual && !linha.includes(atual) && linha.length < 50) {
    linha.unshift(atual);
    atual = atual.gestorId ? porMembro.get(atual.gestorId) : undefined;
  }
  return linha;
}

/** Lê a equipe da agência ativa, com cargos, foto assinada e presença. */
export async function carregarEquipe(
  supabase: SupabaseClient,
  agenciaId: string,
): Promise<PessoaDaEquipe[]> {
  const [{ data: membros }, { data: cargos }, { data: extras }, presenca] =
    await Promise.all([
      supabase
        .from("membros")
        .select("id, pessoa_id, cargo_id, gestor_id")
        .eq("agencia_id", agenciaId)
        .eq("ativo", true)
        .is("excluido_em", null),
      supabase
        .from("cargos")
        .select("id, nome, tipo")
        .eq("agencia_id", agenciaId)
        .is("excluido_em", null),
      supabase
        .from("membros_cargos")
        .select("membro_id, cargo_id")
        .eq("agencia_id", agenciaId)
        .is("excluido_em", null),
      supabase.rpc("presenca_da_equipe"),
    ]);
  const cargoPorId = new Map(
    (cargos ?? []).map((c) => [
      c.id as string,
      c as { nome: string; tipo: string },
    ]),
  );
  const daEquipe = (membros ?? []).filter(
    (m) => cargoPorId.get(m.cargo_id as string)?.tipo === "equipe",
  );
  const { data: pessoas } = await supabase
    .from("pessoas")
    .select("id, nome, email, telefone, avatar_url")
    .in(
      "id",
      daEquipe.map((m) => m.pessoa_id as string),
    );
  const fotos = (pessoas ?? []).filter((p) => p.avatar_url);
  const { data: assinadas } = fotos.length
    ? await supabase.storage.from("avatares").createSignedUrls(
        fotos.map((p) => p.avatar_url as string),
        3600,
      )
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const urlPorCaminho = new Map(
    (assinadas ?? []).map((a) => [a.path ?? "", a.signedUrl]),
  );
  const presencaPorPessoa = new Map(
    (
      (presenca.data ?? []) as {
        pessoa_id: string;
        online: boolean;
        visto_em: string | null;
      }[]
    ).map((p) => [p.pessoa_id, p]),
  );

  return daEquipe.map((m) => {
    const p = (pessoas ?? []).find((x) => x.id === m.pessoa_id);
    const pr = presencaPorPessoa.get(m.pessoa_id as string);
    return {
      membroId: m.id as string,
      pessoaId: m.pessoa_id as string,
      nome: (p?.nome as string) || (p?.email as string) || "Sem nome",
      email: (p?.email as string) ?? "",
      telefone: (p?.telefone as string | null) ?? null,
      foto: p?.avatar_url
        ? (urlPorCaminho.get(p.avatar_url as string) ?? null)
        : null,
      cargo: cargoPorId.get(m.cargo_id as string)?.nome ?? "",
      cargosExtras: (extras ?? [])
        .filter((e) => e.membro_id === m.id)
        .map((e) => cargoPorId.get(e.cargo_id as string)?.nome ?? "")
        .filter(Boolean),
      gestorId: (m.gestor_id as string | null) ?? null,
      online: pr?.online ?? false,
      vistoEm: pr?.visto_em ?? null,
    };
  });
}
