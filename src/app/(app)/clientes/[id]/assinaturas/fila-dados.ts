import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { conteudoPublicado, pastaDaAssinatura, renderizarPublicada, type PessoaPublicada } from "@/lib/assinatura-publicada";
import { supabaseEnv } from "@/lib/supabase/env";
import type { AssinaturaNaFila } from "./fila";

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export async function carregarFila(banco: SupabaseClient, agencia: string, cliente: string): Promise<{
  itens: AssinaturaNaFila[]; disponivel: boolean; erro: string | null;
}> {
  const { data, error } = await banco.from("assinaturas_publicadas")
    .select("id, nome, email, cargo, departamento, telefone, conteudo, criado_em")
    .eq("agencia_id", agencia).eq("cliente_id", cliente).is("excluido_em", null)
    .order("criado_em", { ascending: false }).limit(200)
    .overrideTypes<(PessoaPublicada & { id: string; conteudo: unknown; criado_em: string })[], { merge: false }>();
  if (error) {
    const semTabela = error.code === "PGRST205" || error.code === "42P01";
    return {
      itens: [], disponivel: !semTabela,
      erro: semTabela ? "A fila depende da migração de assinaturas publicadas neste banco."
        : "Não foi possível carregar as assinaturas publicadas. Atualize a página para tentar de novo.",
    };
  }
  const { url } = supabaseEnv();
  let ilegiveis = 0;
  const itens = data.flatMap(({ id, conteudo, criado_em, ...pessoa }) => {
    const lido = conteudoPublicado.safeParse(conteudo);
    if (!lido.success) {
      ilegiveis++;
      return [];
    }
    const { corpo, html } = renderizarPublicada(lido.data, pessoa, pastaDaAssinatura(cliente, id), url);
    return [{
      id, nome: pessoa.nome, email: pessoa.email, cargo: pessoa.cargo,
      publicadaEm: dataHora.format(new Date(criado_em)), fundo: lido.data.fundo, corpo, html,
    }];
  });
  if (ilegiveis) console.error("Assinaturas publicadas com conteúdo inválido", { cliente, quantidade: ilegiveis });
  return { itens, disponivel: true, erro: null };
}
