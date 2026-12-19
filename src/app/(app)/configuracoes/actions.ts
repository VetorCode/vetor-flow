"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { origemDoSite } from "@/lib/site";
import { enviarLinkDeAcesso } from "@/lib/supabase/envio-link";
import { ehPermissao } from "@/lib/permissoes";
import { BLOCOS, PERFIS } from "@/lib/painel";
import { ICONES_SERVICO } from "@/lib/servicos";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";

// Todas as ações gravam na agência ativa. Quem pode o quê é decidido pelo RLS do banco;
// aqui só validamos o formato dos dados e traduzimos os erros.

async function contexto() {
  const { ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  return { supabase: await criarClienteServidor(), agencia: ativo.agencia.id };
}

const uuid = z.string().uuid();
const texto = (min: number, max: number, nome: string) =>
  z
    .string()
    .trim()
    .min(min, `${nome}: use pelo menos ${min} letras.`)
    .max(max, `${nome}: no máximo ${max} caracteres.`);

function primeiroErro(r: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string {
  return r.success ? "" : (r.error?.issues[0]?.message ?? "Dados inválidos.");
}

function pronto(ok: string): EstadoAcao {
  revalidatePath("/configuracoes", "layout");
  revalidatePath("/clientes", "layout");
  return { ok };
}

// ---------------------------------------------------------------------------
// Membros e convites
// ---------------------------------------------------------------------------

const conviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Digite um e-mail válido."),
  cargo_id: uuid,
  cliente_id: uuid.optional(),
});

export async function convidar(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = conviteSchema.safeParse({
    email: form.get("email"),
    cargo_id: form.get("cargo_id"),
    cliente_id: form.get("cliente_id") || undefined,
  });
  if (!r.success) return { erro: primeiroErro(r) };
  const { supabase, agencia } = await contexto();

  const acesso = {
    pode_solicitar: form.get("pode_solicitar") === "on",
    pode_comentar: form.get("pode_comentar") === "on",
    pode_aprovar: form.get("pode_aprovar") === "on",
    pode_ver_contrato: form.get("pode_ver_contrato") === "on",
    pode_ver_resultados: form.get("pode_ver_resultados") === "on",
  };

  const { data, error } = await supabase
    .from("convites")
    .insert({
      agencia_id: agencia,
      ...r.data,
      cliente_id: r.data.cliente_id ?? null,
      acesso,
    })
    .select("id")
    .single();
  if (error) return { erro: traduzirErroBanco(error) };

  revalidatePath("/configuracoes", "layout");
  const origem = await origemDoSite();
  const link = `${origem}/convite/${data.id}`;
  // E-mail automático com link de acesso que volta para o convite.
  const envio = await enviarLinkDeAcesso(
    r.data.email,
    `${origem}/auth/callback?proximo=${encodeURIComponent(`/convite/${data.id}`)}`,
  );
  return {
    ok: envio.ok
      ? `Convite criado e enviado por e-mail para ${r.data.email}. Se preferir, copie o link e mande também pelo WhatsApp.`
      : `Convite criado para ${r.data.email}, mas o e-mail não saiu${envio.limite ? " (limite de envios por hora)" : ""}. Copie o link e envie para a pessoa.`,
    link,
  };
}

export async function reenviarConvite(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Convite inválido." };
  const { supabase } = await contexto();
  const { data: cv } = await supabase
    .from("convites")
    .select("id, email, expira_em")
    .eq("id", id.data)
    .is("aceito_em", null)
    .is("excluido_em", null)
    .maybeSingle();
  if (!cv) return { erro: "Convite não encontrado." };
  if (new Date(cv.expira_em).getTime() < Date.now())
    return { erro: "Convite vencido. Cancele e crie outro." };
  const origem = await origemDoSite();
  const envio = await enviarLinkDeAcesso(
    cv.email,
    `${origem}/auth/callback?proximo=${encodeURIComponent(`/convite/${cv.id}`)}`,
  );
  if (!envio.ok) {
    return {
      erro: envio.limite
        ? "Muitos envios seguidos. Espere um minuto."
        : "O e-mail não saiu. Copie o link e envie.",
    };
  }
  return { ok: `E-mail reenviado para ${cv.email}.` };
}

export async function cancelarConvite(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Convite inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase
    .from("convites")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data);
  return error
    ? { erro: traduzirErroBanco(error) }
    : pronto("Convite cancelado.");
}

export async function mudarCargoMembro(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const membro = uuid.safeParse(form.get("membro_id"));
  const cargo = uuid.safeParse(form.get("cargo_id"));
  if (!membro.success || !cargo.success) return { erro: "Escolha um cargo." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("membros")
    .update({ cargo_id: cargo.data })
    .eq("id", membro.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto("Cargo alterado.");
}

/** Cargo extra: a pessoa soma as permissões e as etapas de mais um cargo. */
export async function adicionarCargoExtra(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const membro = uuid.safeParse(form.get("membro_id"));
  const cargo = uuid.safeParse(form.get("cargo_id"));
  if (!membro.success || !cargo.success)
    return { erro: "Escolha o cargo extra." };
  const { supabase, agencia } = await contexto();
  const { error } = await supabase.from("membros_cargos").insert({
    agencia_id: agencia,
    membro_id: membro.data,
    cargo_id: cargo.data,
  });
  if (error) {
    return {
      erro:
        error.code === "23505"
          ? "A pessoa já tem esse cargo."
          : traduzirErroBanco(error),
    };
  }
  return pronto("Cargo adicionado.");
}

export async function removerCargoExtra(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Cargo inválido." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("membros_cargos")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto("Cargo removido.");
}

export async function alternarMembro(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const membro = uuid.safeParse(form.get("membro_id"));
  if (!membro.success) return { erro: "Membro inválido." };
  const ativo = form.get("ativo") === "true";
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("membros")
    .update({ ativo })
    .eq("id", membro.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto(ativo ? "Acesso reativado." : "Acesso desativado.");
}

export async function excluirMembro(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const membro = uuid.safeParse(form.get("membro_id"));
  if (!membro.success) return { erro: "Membro inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("excluir_membro", {
    p_membro: membro.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto("Usuário excluído.");
}

// ---------------------------------------------------------------------------
// Cargos
// ---------------------------------------------------------------------------

export async function salvarCargo(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const nome = texto(2, 60, "Nome do cargo").safeParse(form.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome) };
  if (id && !id.success) return { erro: "Cargo inválido." };
  const permissoes = form.getAll("permissoes").map(String).filter(ehPermissao);
  const { supabase, agencia } = await contexto();

  const { data, error } = id
    ? await supabase
        .from("cargos")
        .update({ nome: nome.data, permissoes })
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("cargos")
        .insert({
          agencia_id: agencia,
          nome: nome.data,
          tipo: "equipe",
          permissoes,
        })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto(id ? "Cargo salvo." : "Cargo criado.");
}

// ---------------------------------------------------------------------------
// Unidades
// ---------------------------------------------------------------------------

const cor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor inválida.");

export async function salvarUnidade(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const nome = texto(2, 60, "Nome da unidade").safeParse(form.get("nome"));
  const c = cor.safeParse(form.get("cor") || "#0E7C74");
  if (!nome.success) return { erro: primeiroErro(nome) };
  if (!c.success) return { erro: primeiroErro(c) };
  if (id && !id.success) return { erro: "Unidade inválida." };
  const { supabase, agencia } = await contexto();
  const { data, error } = id
    ? await supabase
        .from("unidades")
        .update({ nome: nome.data, cor: c.data })
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("unidades")
        .insert({ agencia_id: agencia, nome: nome.data, cor: c.data })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto(id ? "Unidade salva." : "Unidade criada.");
}

export async function removerUnidade(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Unidade inválida." };
  const { supabase } = await contexto();
  const { count } = await supabase
    .from("servicos")
    .select("id", { count: "exact", head: true })
    .eq("unidade_id", id.data)
    .is("excluido_em", null);
  if (count)
    return {
      erro: "Há serviços nesta unidade. Mude-os de unidade antes de remover.",
    };
  const { error } = await supabase
    .from("unidades")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data);
  return error
    ? { erro: traduzirErroBanco(error) }
    : pronto("Unidade removida.");
}

// ---------------------------------------------------------------------------
// Serviços e formatos
// ---------------------------------------------------------------------------

const medida = z.enum(["peca", "hora", "diaria"]);

export async function salvarServico(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const nome = texto(2, 80, "Nome do serviço").safeParse(form.get("nome"));
  const m = medida.safeParse(form.get("medida") || "peca");
  const unidade = form.get("unidade_id")
    ? uuid.safeParse(form.get("unidade_id"))
    : null;
  if (!nome.success) return { erro: primeiroErro(nome) };
  if (!m.success || (id && !id.success) || (unidade && !unidade.success))
    return { erro: "Dados inválidos." };
  // ícone e cor são opcionais: quem não manda, não muda
  const icone = String(form.get("icone") ?? "");
  const cor = String(form.get("cor") ?? "");
  if (icone && !(icone in ICONES_SERVICO)) return { erro: "Ícone inválido." };
  if (cor && !/^#[0-9a-fA-F]{6}$/.test(cor)) return { erro: "Cor inválida." };
  const { supabase, agencia } = await contexto();
  const valores = {
    nome: nome.data,
    medida: m.data,
    unidade_id: unidade?.data ?? null,
    ...(icone ? { icone } : {}),
    ...(cor ? { cor: cor.toLowerCase() } : {}),
  };
  const { data, error } = id
    ? await supabase
        .from("servicos")
        .update(valores)
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("servicos")
        .insert({ agencia_id: agencia, ...valores })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto(id ? "Serviço salvo." : "Serviço criado.");
}

/** Gestor ou dono confirma (entra no catálogo) ou recusa um serviço sugerido pelo comercial. */
export async function decidirServicoSugerido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const decisao = z
    .enum(["confirmado", "recusado"])
    .safeParse(form.get("decisao"));
  if (!id.success || !decisao.success) return { erro: "Dados inválidos." };
  const motivo = String(form.get("motivo") ?? "").slice(0, 300);
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("decidir_servico_sugerido", {
    p_id: id.data,
    p_decisao: decisao.data,
    p_motivo: motivo,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/configuracoes/servicos");
  revalidatePath("/propostas", "layout");
  return pronto(
    decisao.data === "confirmado"
      ? "Serviço confirmado e incluído no catálogo."
      : "Serviço recusado.",
  );
}

export async function salvarFormato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const servico = uuid.safeParse(form.get("servico_id"));
  const nome = texto(2, 80, "Nome do formato").safeParse(form.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome) };
  if (!servico.success || (id && !id.success))
    return { erro: "Dados inválidos." };
  const descricao =
    String(form.get("descricao") ?? "")
      .trim()
      .slice(0, 500) || null;
  // o formulário manda um "off" escondido antes da caixa: marcada, chega também "on"
  const ativo = form.has("ativo") ? form.getAll("ativo").includes("on") : true;
  const tipoPeca = z
    .enum(["social", "design", "video", "outros"])
    .safeParse(form.get("tipo_peca"));
  const { supabase, agencia } = await contexto();
  const { data, error } = id
    ? await supabase
        .from("formatos")
        .update({
          nome: nome.data,
          descricao,
          servico_id: servico.data,
          ativo,
          ...(tipoPeca.success && { tipo_peca: tipoPeca.data }),
        })
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("formatos")
        .insert({
          agencia_id: agencia,
          servico_id: servico.data,
          nome: nome.data,
          descricao,
        })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto(id ? "Formato salvo." : "Formato criado.");
}

// ---------------------------------------------------------------------------
// Tarefas do formato
// ---------------------------------------------------------------------------

const tipoTarefa = z.enum([
  "trabalho",
  "aprovacao_interna",
  "aprovacao_cliente",
]);

export async function salvarTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const formato = uuid.safeParse(form.get("formato_id"));
  const titulo = texto(2, 80, "Título").safeParse(form.get("titulo"));
  const tipo = tipoTarefa.safeParse(form.get("tipo"));
  const dias = z.coerce
    .number()
    .int()
    .min(0, "Dias: 0 ou mais.")
    .max(60, "Dias: no máximo 60.")
    .safeParse(form.get("dias"));
  if (!titulo.success) return { erro: primeiroErro(titulo) };
  if (!dias.success) return { erro: primeiroErro(dias) };
  if (!formato.success || !tipo.success || (id && !id.success))
    return { erro: "Dados inválidos." };

  const clienteAprova = tipo.data === "aprovacao_cliente";
  const cargo = clienteAprova ? null : uuid.safeParse(form.get("cargo_id"));
  if (cargo && !cargo.success)
    return { erro: "Escolha o cargo que faz esta tarefa." };
  const pos = !clienteAprova && form.get("pos_publicacao") === "on";
  const entrega = z
    .enum(["nenhuma", "briefing", "conteudo", "arquivo"])
    .safeParse(form.get("entrega") || "nenhuma");
  if (!entrega.success) return { erro: "Escolha o que a tarefa entrega." };

  const valores = {
    titulo: titulo.data,
    tipo: tipo.data,
    entrega: tipo.data === "trabalho" ? entrega.data : "nenhuma",
    cargo_id: cargo?.data ?? null,
    dias: dias.data,
    pos_publicacao: pos,
  };
  const { supabase, agencia } = await contexto();

  if (id) {
    const { data, error } = await supabase
      .from("formato_tarefas")
      .update(valores)
      .eq("id", id.data)
      .select("id");
    if (error) return { erro: traduzirErroBanco(error) };
    if (!data?.length)
      return { erro: "Você não tem permissão para fazer isso." };
    return pronto("Tarefa salva.");
  }

  const { data: ultima } = await supabase
    .from("formato_tarefas")
    .select("ordem")
    .eq("formato_id", formato.data)
    .is("excluido_em", null)
    .order("ordem", { ascending: false })
    .limit(1);
  const { error } = await supabase.from("formato_tarefas").insert({
    agencia_id: agencia,
    formato_id: formato.data,
    ordem: (ultima?.[0]?.ordem ?? 0) + 1,
    ...valores,
  });
  return error
    ? { erro: traduzirErroBanco(error) }
    : pronto("Tarefa adicionada.");
}

export async function removerTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Tarefa inválida." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("formato_tarefas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto("Tarefa removida.");
}

/** Sobe ou desce uma tarefa e renumera a ordem do formato (1, 2, 3...). */
export async function moverTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const direcao = form.get("direcao") === "subir" ? -1 : 1;
  if (!id.success) return { erro: "Tarefa inválida." };
  const { supabase } = await contexto();

  const { data: atual } = await supabase
    .from("formato_tarefas")
    .select("formato_id")
    .eq("id", id.data)
    .single();
  if (!atual) return { erro: "Tarefa não encontrada." };
  const { data: lista } = await supabase
    .from("formato_tarefas")
    .select("id")
    .eq("formato_id", atual.formato_id)
    .is("excluido_em", null)
    .order("ordem")
    .order("criado_em");
  const ids = (lista ?? []).map((t) => t.id as string);
  const i = ids.indexOf(id.data);
  const j = i + direcao;
  if (i < 0 || j < 0 || j >= ids.length) return {};
  [ids[i], ids[j]] = [ids[j], ids[i]];

  for (const [pos, tid] of ids.entries()) {
    const { error } = await supabase
      .from("formato_tarefas")
      .update({ ordem: pos + 1 })
      .eq("id", tid);
    if (error) return { erro: traduzirErroBanco(error) };
  }
  return pronto("Ordem alterada.");
}

// ---------------------------------------------------------------------------
// Painel: limites de alerta e blocos por perfil
// ---------------------------------------------------------------------------

const limite = (nome: string, max: number) =>
  z.coerce
    .number({ message: `${nome}: digite um número.` })
    .int(`${nome}: use um número inteiro.`)
    .min(1, `${nome}: o mínimo é 1.`)
    .max(max, `${nome}: o máximo é ${max}.`);

const painelSchema = z.object({
  limite_refacoes: limite("Refações", 20),
  dias_triagem_parada: limite("Dias de triagem parada", 30),
  dias_aprovacao_parada: limite("Dias esperando o cliente", 30),
  atrasos_criticos: limite("Atrasos críticos", 50),
});

export async function salvarPainel(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = painelSchema.safeParse({
    limite_refacoes: form.get("limite_refacoes"),
    dias_triagem_parada: form.get("dias_triagem_parada"),
    dias_aprovacao_parada: form.get("dias_aprovacao_parada"),
    atrasos_criticos: form.get("atrasos_criticos"),
  });
  if (!r.success) return { erro: primeiroErro(r) };

  // o formulário manda uma caixa por perfil e bloco; caixa desmarcada não vem no envio
  const blocos: Record<string, Record<string, boolean>> = {};
  for (const perfil of PERFIS) {
    for (const b of BLOCOS) {
      if (!b.perfis.includes(perfil)) continue;
      (blocos[perfil] ??= {})[b.chave] = form.has(`bloco:${perfil}:${b.chave}`);
    }
  }

  const { supabase, agencia } = await contexto();
  const { data: atual } = await supabase
    .from("painel_configuracoes")
    .select("id")
    .eq("agencia_id", agencia)
    .is("excluido_em", null)
    .maybeSingle();
  const { error } = atual
    ? await supabase
        .from("painel_configuracoes")
        .update({ ...r.data, blocos })
        .eq("id", atual.id)
    : await supabase
        .from("painel_configuracoes")
        .insert({ agencia_id: agencia, ...r.data, blocos });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/painel");
  return pronto("Painel salvo.");
}

// ---------------------------------------------------------------------------
// Cor da agência (capa dos relatórios). Os logos ficam no kit de marca (marca_arquivos).
// ---------------------------------------------------------------------------

export async function salvarCorAgencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cor = String(form.get("cor") ?? "").trim();
  if (cor && !/^#[0-9a-fA-F]{6}$/.test(cor))
    return { erro: "Cor inválida. Escolha uma cor no seletor." };
  const { supabase, agencia } = await contexto();
  const { data: atual, error: eLer } = await supabase
    .from("agencias")
    .select("marca")
    .eq("id", agencia)
    .single();
  if (eLer) return { erro: traduzirErroBanco(eLer) };
  const marca = { ...((atual?.marca ?? {}) as Record<string, unknown>) };
  if (cor) marca.cor_destaque = cor;
  else delete marca.cor_destaque;
  const { data, error } = await supabase
    .from("agencias")
    .update({ marca })
    .eq("id", agencia)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Você não tem permissão para fazer isso." };
  return pronto("Cor salva. Ela já vale nos próximos relatórios.");
}

// ---------------------------------------------------------------------------
// Pacotes de serviços
// ---------------------------------------------------------------------------

const itemPacote = z.object({
  servico_id: uuid.nullable().default(null),
  titulo: texto(2, 160, "Nome do serviço do pacote"),
  descricao: z.string().trim().max(2000).default(""),
  inclui: z.array(z.string().trim().max(200)).max(30).default([]),
  quantidade: z.coerce.number().int().min(1).max(100000).default(1),
  periodicidade: z.enum(["mensal", "vigencia", "avulso"]),
  valor: z.string().max(20).default(""),
});
const pacote = z.object({
  id: uuid.nullable(),
  nome: texto(2, 80, "Nome do pacote"),
  descricao: z.string().trim().max(1000).default(""),
  itens: z
    .array(itemPacote)
    .min(1, "O pacote precisa de pelo menos 1 serviço.")
    .max(40),
});
export type DadosPacote = z.input<typeof pacote>;

export async function salvarPacote(dados: DadosPacote): Promise<EstadoAcao> {
  const r = pacote.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const { lerDinheiro } = await import("@/lib/contratos");
  const itens = [];
  for (const i of r.data.itens) {
    const valor = i.valor === "" ? 0 : lerDinheiro(i.valor);
    if (valor === null || Number.isNaN(valor))
      return {
        erro: `Valor de "${i.titulo}": use algo como 1500 ou 1.500,50.`,
      };
    itens.push({
      servico_id: i.servico_id,
      titulo: i.titulo,
      descricao: i.descricao,
      inclui: i.inclui.filter(Boolean),
      quantidade: i.quantidade,
      periodicidade: i.periodicidade,
      valor_unitario: valor,
    });
  }
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("salvar_pacote", {
    p_id: r.data.id,
    p_nome: r.data.nome,
    p_descricao: r.data.descricao,
    p_itens: itens,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/configuracoes/pacotes");
  revalidatePath("/propostas", "layout");
  return pronto("Pacote salvo.");
}

export async function excluirPacote(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pacote inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("excluir_pacote", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/configuracoes/pacotes");
  revalidatePath("/propostas", "layout");
  return pronto("Pacote excluído.");
}
