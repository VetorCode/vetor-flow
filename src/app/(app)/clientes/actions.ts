"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LIMITE_LOCALIZACAO } from "@/lib/clientes";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { enviarLinkDeAcesso } from "@/lib/supabase/envio-link";
import { origemDoSite } from "@/lib/site";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { nomeDeArquivoSeguro } from "@/lib/texto";
import { periodoDoPlano } from "@/lib/planejamento";

// Quem pode o quê é decidido pelo RLS. Aqui: validação, gravação e mensagens.

async function contexto() {
  const { ativo } = await obterSessao();
  if (!ativo) throw new Error("Sem agência ativa");
  return { supabase: await criarClienteServidor(), agencia: ativo.agencia.id };
}

const uuid = z.string().uuid();
const opcional = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s ? s : null;
};
const SEM_PERMISSAO = "Você não tem permissão para fazer isso.";

function pronto(cliente: string, ok: string): EstadoAcao {
  revalidatePath(`/clientes/${cliente}`, "layout");
  revalidatePath("/clientes");
  return { ok };
}

// ---------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------

const dadosCliente = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Nome: use pelo menos 2 letras.")
    .max(120, "Nome longo demais."),
  codigo: z
    .string()
    .trim()
    .max(20, "Código: no máximo 20 caracteres.")
    .nullable(),
  segmento: z.string().trim().max(80).nullable(),
  status: z.enum(["prospect", "ativo", "pausado", "encerrado"]),
  responsavel_id: uuid.nullable(),
  site: z.string().trim().max(200).nullable(),
  rodadas_ajuste: z.coerce
    .number()
    .int()
    .min(0, "Rodadas: 0 ou mais.")
    .max(20, "Rodadas: no máximo 20."),
  cobra_rodada_extra: z.boolean(),
});

function lerCliente(form: FormData) {
  return dadosCliente.safeParse({
    nome: form.get("nome"),
    codigo: opcional(form.get("codigo")),
    segmento: opcional(form.get("segmento")),
    status: form.get("status") || "ativo",
    responsavel_id: opcional(form.get("responsavel_id")),
    site: opcional(form.get("site")),
    rodadas_ajuste: form.get("rodadas_ajuste") ?? 2,
    cobra_rodada_extra: form.get("cobra_rodada_extra") === "on",
  });
}

export async function criarCliente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = lerCliente(form);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("clientes")
    .insert({ agencia_id: agencia, ...r.data, redes: {} })
    .select("id")
    .single();
  if (error)
    return {
      erro:
        error.code === "23505"
          ? "Já existe um cliente com esse código."
          : traduzirErroBanco(error),
    };
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function salvarCliente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const r = lerCliente(form);
  if (!id.success) return { erro: "Cliente inválido." };
  if (!r.success) return { erro: r.error.issues[0].message };
  const localizacao = z.string().max(
    LIMITE_LOCALIZACAO, `A localização pode ter até ${LIMITE_LOCALIZACAO} caracteres.`,
  ).nullable().safeParse(opcional(form.get("localizacao")));
  if (!localizacao.success) return { erro: localizacao.error.issues[0].message };
  const redes = {
    instagram: opcional(form.get("instagram")),
    linkedin: opcional(form.get("linkedin")),
    facebook: opcional(form.get("facebook")),
    youtube: opcional(form.get("youtube")),
    tiktok: opcional(form.get("tiktok")),
  };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("clientes")
    .update({
      ...r.data,
      ...(form.has("localizacao") ? { localizacao: localizacao.data } : {}),
      redes,
      aprovador_final:
        opcional(form.get("aprovador_final"))?.slice(0, 200) ?? null,
    })
    .eq("id", id.data)
    .select("id");
  if (error)
    return {
      erro:
        error.code === "23505"
          ? "Já existe um cliente com esse código."
          : traduzirErroBanco(error),
    };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/portal/assinatura");
  return pronto(id.data, "Dados salvos.");
}

// ---------------------------------------------------------------------------
// Marca
// ---------------------------------------------------------------------------

export async function salvarMarca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  const cores = String(form.get("cores") ?? "")
    .split(/[\s,;]+/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => (c.startsWith("#") ? c : `#${c}`).toUpperCase());
  const invalida = cores.find((c) => !/^#[0-9A-F]{6}$/.test(c));
  if (invalida)
    return { erro: `Cor inválida: ${invalida}. Use o formato #0E7C74.` };
  const campo = (n: string) => opcional(form.get(n))?.slice(0, 5000) ?? null;

  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("cliente_marca")
    .update({
      briefing: campo("briefing"),
      tom_de_voz: campo("tom_de_voz"),
      missao: campo("missao"),
      visao: campo("visao"),
      valores: campo("valores"),
      padroes_visuais: campo("padroes_visuais"),
      fontes: campo("fontes"),
      cores,
    })
    .eq("cliente_id", cliente.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Marca salva.");
}

// ---------------------------------------------------------------------------
// Contatos
// ---------------------------------------------------------------------------

const contatoSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Nome do contato: use pelo menos 2 letras.")
    .max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("E-mail do contato inválido.")
    .nullable(),
  telefone: z.string().trim().max(40).nullable(),
  cargo: z.string().trim().max(80).nullable(),
});

export async function salvarContato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const r = contatoSchema.safeParse({
    nome: form.get("nome"),
    email: opcional(form.get("email")),
    telefone: opcional(form.get("telefone")),
    cargo: opcional(form.get("cargo")),
  });
  if (!cliente.success || (id && !id.success))
    return { erro: "Dados inválidos." };
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase, agencia } = await contexto();
  const { data, error } = id
    ? await supabase
        .from("contatos")
        .update(r.data)
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("contatos")
        .insert({ agencia_id: agencia, cliente_id: cliente.data, ...r.data })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, id ? "Contato salvo." : "Contato adicionado.");
}

export async function removerContato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("contatos")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Contato removido.");
}

// ---------------------------------------------------------------------------
// Datas comemorativas do cliente
// ---------------------------------------------------------------------------

const dataComemorativaSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(2, "Dê um nome à data (2 letras ou mais).")
    .max(120, "Nome longo demais."),
  dia: z.coerce
    .number()
    .int()
    .min(1, "Dia: de 1 a 31.")
    .max(31, "Dia: de 1 a 31."),
  mes: z.coerce
    .number()
    .int()
    .min(1, "Escolha o mês.")
    .max(12, "Escolha o mês."),
  ano: z.coerce
    .number()
    .int()
    .min(2020, "Ano inválido.")
    .max(2100, "Ano inválido.")
    .nullable(),
  antecedencia_dias: z.coerce
    .number()
    .int()
    .min(0, "Antecedência inválida.")
    .max(90, "Antecedência: até 90 dias."),
  observacao: z
    .string()
    .trim()
    .max(500, "Observação: até 500 letras.")
    .nullable(),
});

const DIAS_DO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export async function salvarDataComemorativa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = form.get("id") ? uuid.safeParse(form.get("id")) : null;
  const r = dataComemorativaSchema.safeParse({
    titulo: form.get("titulo"),
    dia: form.get("dia"),
    mes: form.get("mes"),
    ano: opcional(form.get("ano")),
    antecedencia_dias: form.get("antecedencia_dias") ?? 21,
    observacao: opcional(form.get("observacao")),
  });
  if (!cliente.success || (id && !id.success))
    return { erro: "Dados inválidos." };
  if (!r.success) return { erro: r.error.issues[0].message };
  if (r.data.dia > DIAS_DO_MES[r.data.mes - 1])
    return { erro: "Esse dia não existe nesse mês." };
  const { supabase, agencia } = await contexto();
  const { data, error } = id
    ? await supabase
        .from("datas_comemorativas")
        .update(r.data)
        .eq("id", id.data)
        .select("id")
    : await supabase
        .from("datas_comemorativas")
        .insert({ agencia_id: agencia, cliente_id: cliente.data, ...r.data })
        .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  return pronto(cliente.data, id ? "Data salva." : "Data adicionada.");
}

export async function removerDataComemorativa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("datas_comemorativas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  return pronto(cliente.data, "Data removida.");
}

// ---------------------------------------------------------------------------
// Equipe do cliente
// ---------------------------------------------------------------------------

export async function adicionarEquipe(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const pessoa = uuid.safeParse(form.get("pessoa_id"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  if (!pessoa.success)
    return { erro: "Escolha a pessoa que vai atender este cliente." };
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("cliente_equipe")
    .insert({
      agencia_id: agencia,
      cliente_id: cliente.data,
      pessoa_id: pessoa.data,
    })
    .select("id");
  if (error) {
    if (error.code === "23505")
      return { erro: "Essa pessoa já está na equipe deste cliente." };
    return { erro: traduzirErroBanco(error) };
  }
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Pessoa adicionada à equipe.");
}

export async function removerEquipe(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("cliente_equipe")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(
    cliente.data,
    "Pessoa removida da equipe. As tarefas já atribuídas a ela continuam com ela até serem reatribuídas.",
  );
}

// ---------------------------------------------------------------------------
// Acesso ao portal (contatos com login)
// ---------------------------------------------------------------------------

const FLAGS = [
  "pode_solicitar",
  "pode_comentar",
  "pode_aprovar",
  "pode_ver_contrato",
  "pode_ver_resultados",
] as const;
const lerFlags = (form: FormData) =>
  Object.fromEntries(FLAGS.map((f) => [f, form.get(f) === "on"])) as Record<
    (typeof FLAGS)[number],
    boolean
  >;

export async function convidarContato(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const email = z
    .string()
    .trim()
    .toLowerCase()
    .email("Digite um e-mail válido.")
    .safeParse(form.get("email"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  if (!email.success) return { erro: email.error.issues[0].message };
  const { supabase, agencia } = await contexto();

  const { data: cargo } = await supabase
    .from("cargos")
    .select("id")
    .eq("agencia_id", agencia)
    .eq("chave", "cliente")
    .maybeSingle();
  if (!cargo)
    return {
      erro: "O cargo Cliente não foi encontrado nas configurações da agência.",
    };

  const { data, error } = await supabase
    .from("convites")
    .insert({
      agencia_id: agencia,
      email: email.data,
      cargo_id: cargo.id,
      cliente_id: cliente.data,
      acesso: lerFlags(form),
    })
    .select("id")
    .single();
  if (error) return { erro: traduzirErroBanco(error) };

  const origem = await origemDoSite();
  const envio = await enviarLinkDeAcesso(
    email.data,
    `${origem}/auth/callback?proximo=${encodeURIComponent(`/convite/${data.id}`)}`,
  );
  revalidatePath(`/clientes/${cliente.data}`, "layout");
  return {
    ok: envio.ok
      ? `Convite enviado por e-mail para ${email.data}.`
      : `Convite criado, mas o e-mail não saiu. Copie o link e envie para ${email.data}.`,
    link: `${origem}/convite/${data.id}`,
  };
}

export async function salvarAcesso(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("acessos_cliente")
    .update(lerFlags(form))
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Permissões salvas.");
}

export async function removerAcesso(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("acessos_cliente")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Acesso removido.");
}

// ---------------------------------------------------------------------------
// Arquivos
// ---------------------------------------------------------------------------

export type Upload = { erro?: string; caminho?: string; token?: string };

/** Passo 1: reserva o caminho e devolve um token de envio direto ao Storage. */
export async function prepararUpload(
  cliente: string,
  nomeArquivo: string,
): Promise<Upload> {
  if (!uuid.safeParse(cliente).success) return { erro: "Cliente inválido." };
  const { supabase, agencia } = await contexto();
  const caminho = `${agencia}/clientes/${cliente}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return {
      erro: "Você não tem permissão para enviar arquivos deste cliente.",
    };
  return { caminho, token: data.token };
}

const registroSchema = z.object({
  cliente_id: uuid,
  caminho: z.string().min(10),
  nome: z.string().trim().min(1).max(200),
  categoria: z.enum(["logo", "manual", "fotos", "outros"]),
  tamanho: z.coerce.number().int().min(0),
  tipo_mime: z.string().max(120).nullable(),
});

/** Passo 2: depois do envio, registra o arquivo na ficha. */
export async function registrarArquivo(
  dados: z.input<typeof registroSchema>,
): Promise<EstadoAcao> {
  const r = registroSchema.safeParse(dados);
  if (!r.success) return { erro: "Dados do arquivo inválidos." };
  const { supabase, agencia } = await contexto();
  const { error } = await supabase
    .from("arquivos_cliente")
    .insert({ agencia_id: agencia, ...r.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(r.data.cliente_id, "Arquivo enviado.");
}

export async function removerArquivo(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("arquivos_cliente")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Arquivo removido da ficha.");
}

// ---------------------------------------------------------------------------
// Planejamento editorial (anual, semestral e mensal) e seus temas
// ---------------------------------------------------------------------------

const planoSchema = z.object({
  nivel: z.enum(["anual", "semestral", "mensal"]),
  ano: z.coerce
    .number()
    .int()
    .min(2020, "Ano inválido.")
    .max(2100, "Ano inválido."),
  parte: z.coerce.number().int().min(1).max(12),
  titulo: z
    .string()
    .trim()
    .min(1, "Dê um título ao plano.")
    .max(120, "Título: no máximo 120 caracteres."),
  diretriz: z
    .string()
    .trim()
    .max(4000, "Diretriz: no máximo 4000 caracteres.")
    .nullable(),
});

/** Cria um plano. O período vem do nível; o plano "pai" (ano ou semestre) é ligado sozinho. */
export async function criarPlano(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const r = planoSchema.safeParse({
    nivel: form.get("nivel"),
    ano: form.get("ano"),
    parte: form.get("parte") || 1,
    titulo: form.get("titulo"),
    diretriz: opcional(form.get("diretriz")),
  });
  if (!cliente.success) return { erro: "Cliente inválido." };
  if (!r.success) return { erro: r.error.issues[0].message };
  const { inicio, fim } = periodoDoPlano(
    r.data.nivel,
    r.data.ano,
    r.data.parte,
  );
  const { supabase, agencia } = await contexto();

  const { data: existe } = await supabase
    .from("planejamentos_editoriais")
    .select("id")
    .eq("cliente_id", cliente.data)
    .eq("nivel", r.data.nivel)
    .eq("inicio", inicio)
    .is("excluido_em", null)
    .limit(1);
  if (existe?.length) return { erro: "Já existe um plano para esse período." };

  // pai: o plano de nível acima que cobre este período
  let paiId: string | null = null;
  if (r.data.nivel !== "anual") {
    const { data: candidatos } = await supabase
      .from("planejamentos_editoriais")
      .select("id, nivel, inicio, fim")
      .eq("cliente_id", cliente.data)
      .is("excluido_em", null)
      .lte("inicio", inicio)
      .gte("fim", fim);
    const ordem =
      r.data.nivel === "mensal" ? ["semestral", "anual"] : ["anual"];
    for (const n of ordem) {
      const achado = (candidatos ?? []).find((c) => c.nivel === n);
      if (achado) {
        paiId = achado.id as string;
        break;
      }
    }
  }

  const { data, error } = await supabase
    .from("planejamentos_editoriais")
    .insert({
      agencia_id: agencia,
      cliente_id: cliente.data,
      nivel: r.data.nivel,
      inicio,
      fim,
      titulo: r.data.titulo,
      diretriz: r.data.diretriz,
      pai_id: paiId,
    })
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Plano criado.");
}

export async function salvarPlano(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  const titulo = z
    .string()
    .trim()
    .min(1, "Dê um título ao plano.")
    .max(120)
    .safeParse(form.get("titulo"));
  const diretriz = z
    .string()
    .trim()
    .max(4000, "Diretriz: no máximo 4000 caracteres.")
    .nullable()
    .safeParse(opcional(form.get("diretriz")));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  if (!titulo.success) return { erro: titulo.error.issues[0].message };
  if (!diretriz.success) return { erro: diretriz.error.issues[0].message };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("planejamentos_editoriais")
    .update({ titulo: titulo.data, diretriz: diretriz.data })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Plano salvo.");
}

/** Arquiva o plano e os temas dele (as peças que usavam um tema ficam com o tema, só some da lista). */
export async function arquivarPlano(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const agora = new Date().toISOString();
  const { data, error } = await supabase
    .from("planejamentos_editoriais")
    .update({ excluido_em: agora })
    .eq("id", id.data)
    .is("excluido_em", null)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  await supabase
    .from("temas_editoriais")
    .update({ excluido_em: agora })
    .eq("planejamento_id", id.data)
    .is("excluido_em", null);
  revalidatePath("/producao");
  return pronto(cliente.data, "Plano arquivado.");
}

const temaSchema = z.object({
  frente: z
    .string()
    .trim()
    .min(1, "Informe a frente.")
    .max(60, "Frente: no máximo 60 caracteres."),
  nome: z
    .string()
    .trim()
    .min(1, "Dê um nome ao tema.")
    .max(120, "Tema: no máximo 120 caracteres."),
  descricao: z
    .string()
    .trim()
    .max(2000, "Descrição: no máximo 2000 caracteres.")
    .nullable(),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
});

export async function criarTema(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const plano = uuid.safeParse(form.get("planejamento_id"));
  const r = temaSchema.safeParse({
    frente: form.get("frente"),
    nome: form.get("nome"),
    descricao: opcional(form.get("descricao")),
    cor: form.get("cor") || "#0e7c74",
  });
  if (!cliente.success || !plano.success) return { erro: "Dados inválidos." };
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("temas_editoriais")
    .insert({
      agencia_id: agencia,
      cliente_id: cliente.data,
      planejamento_id: plano.data,
      ...r.data,
    })
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  return pronto(cliente.data, "Tema adicionado.");
}

export async function arquivarTema(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("temas_editoriais")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .is("excluido_em", null)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  return pronto(cliente.data, "Tema removido.");
}

// ---------------------------------------------------------------------------
// Marcas do cliente (ex.: marcas ou linhas de produto da empresa)
// ---------------------------------------------------------------------------

const marcaDoClienteSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(1, "Dê um nome à marca.")
    .max(80, "Nome longo demais."),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
});

export async function criarMarcaDoCliente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const r = marcaDoClienteSchema.safeParse({
    nome: form.get("nome"),
    cor: form.get("cor") || "#0e7c74",
  });
  if (!cliente.success) return { erro: "Cliente inválido." };
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("marcas")
    .insert({ agencia_id: agencia, cliente_id: cliente.data, ...r.data })
    .select("id");
  if (error) {
    if (error.code === "23505")
      return { erro: "Este cliente já tem uma marca com esse nome." };
    return { erro: traduzirErroBanco(error) };
  }
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Marca adicionada.");
}

export async function arquivarMarcaDoCliente(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Marca inválida." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("marcas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .eq("cliente_id", cliente.data)
    .is("excluido_em", null)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(cliente.data, "Marca arquivada.");
}

// ---------------------------------------------------------------------------
// Avisos do cliente (só avisam, não bloqueiam)
// ---------------------------------------------------------------------------

export async function criarAviso(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const titulo = String(form.get("titulo") ?? "").trim();
  const ate = opcional(form.get("ate"));
  if (!cliente.success) return { erro: "Cliente inválido." };
  if (!titulo) return { erro: "Escreva o aviso." };
  if (titulo.length > 120) return { erro: "Título: no máximo 120 letras." };
  if (ate && !/^\d{4}-\d{2}-\d{2}$/.test(ate))
    return { erro: "Use uma data válida." };
  const texto = opcional(form.get("texto"))?.slice(0, 600) ?? null;
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("cliente_avisos")
    .insert({
      agencia_id: agencia,
      cliente_id: cliente.data,
      titulo,
      texto,
      ate,
    })
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  revalidatePath("/pedidos", "layout");
  return pronto(cliente.data, "Aviso criado.");
}

export async function encerrarAviso(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Aviso inválido." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("cliente_avisos")
    .update({ encerrado_em: new Date().toISOString() })
    .eq("id", id.data)
    .eq("cliente_id", cliente.data)
    .is("encerrado_em", null)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  revalidatePath("/producao");
  revalidatePath("/pedidos", "layout");
  return pronto(cliente.data, "Aviso encerrado.");
}

/** A equipe envia o plano para o cliente aprovar (o banco confere permissão e avisa o cliente). */
export async function enviarPlano(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("enviar_planejamento", {
    p_plano: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/portal", "layout");
  return pronto(cliente.data, "Plano enviado ao cliente.");
}

/** Reabre o plano para editar (o cliente deixa de vê-lo até o próximo envio). */
export async function reabrirPlano(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!cliente.success || !id.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("reabrir_planejamento", {
    p_plano: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/portal", "layout");
  return pronto(cliente.data, "Plano reaberto.");
}
