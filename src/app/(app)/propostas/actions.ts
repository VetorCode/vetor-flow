"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerDinheiro } from "@/lib/contratos";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { nomeDeArquivoSeguro } from "@/lib/texto";

// Quem pode o quê é decidido no banco (propostas.editar, contratos.editar). Aqui: validar e gravar.

function atualizar(id?: string) {
  revalidatePath("/propostas");
  if (id) revalidatePath(`/propostas/${id}`);
  revalidatePath("/clientes", "layout");
  revalidatePath("/contratos");
}

const uuid = z.string().uuid();
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Texto longo demais: o máximo é ${max} letras.`)
    .default("");

const item = z.object({
  titulo: z
    .string()
    .trim()
    .min(2, "Cada item precisa de um nome.")
    .max(160, "Nome do item longo demais."),
  descricao: texto(2000),
  inclui: z
    .array(
      z
        .string()
        .trim()
        .max(
          600,
          'Um item de "O que inclui" passou de 600 letras. Divida em linhas menores.',
        ),
    )
    .max(30, 'No máximo 30 linhas em "O que inclui".')
    .default([]),
  etapa: texto(60),
  grupo: texto(60),
  secoes: z
    .array(
      z.object({
        titulo: texto(160),
        texto: texto(4000),
      }),
    )
    .max(30, "No máximo 30 seções por serviço.")
    .default([]),
  prazo: texto(60),
  incluido: z.boolean().default(true),
  vinculo: z.string().default(""), // "formato:<id>", "servico:<id>", "sugestao:<id>" ou vazio
  quantidade: z.coerce
    .number()
    .int("Quantidade deve ser um número inteiro.")
    .min(1, "Quantidade mínima: 1.")
    .max(100000),
  periodicidade: z.enum(["mensal", "vigencia", "avulso"]),
  valor: z.string().max(20),
});

const proposta = z.object({
  id: uuid.nullable(),
  lead_id: uuid.nullable().optional(),
  cliente_id: uuid.nullable(),
  prospecto: texto(120),
  contato_nome: texto(120),
  contato_email: texto(160),
  contato_telefone: texto(30),
  titulo: z
    .string()
    .trim()
    .min(2, "Dê um título à proposta.")
    .max(160, "Título longo demais."),
  introducao: texto(4000),
  condicoes: texto(4000),
  validade: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe até quando a proposta vale.")
    .nullable(),
  pagamento: z
    .object({
      avista: z.object({ ativo: z.boolean(), detalhe: texto(300) }),
      parcelado: z.object({
        ativo: z.boolean(),
        parcelas: z.coerce.number().int().min(1).max(60).default(1),
        detalhe: texto(300),
      }),
      recorrente: z.object({ ativo: z.boolean(), detalhe: texto(300) }),
    })
    .default({
      avista: { ativo: false, detalhe: "" },
      parcelado: { ativo: false, parcelas: 1, detalhe: "" },
      recorrente: { ativo: false, detalhe: "" },
    }),
  agrupar_por: z.enum(["etapa", "grupo", "nenhum"]).default("etapa"),
  blocos: z
    .array(
      z.object({
        tipo: z.enum(["texto", "diagnostico", "destaque"]).default("texto"),
        titulo: texto(160),
        corpo: texto(8000),
        imagens: z
          .array(
            z.object({ caminho: z.string().max(300), legenda: texto(200) }),
          )
          .max(6, "No máximo 6 imagens por bloco.")
          .default([]),
      }),
    )
    .max(20, "No máximo 20 blocos.")
    .default([]),
  itens: z.array(item).max(40, "No máximo 40 itens."),
});

export type DadosProposta = z.input<typeof proposta>;
export type RespostaProposta = EstadoAcao & { id?: string };

/** Cria ou atualiza a proposta (rascunho ou enviada) com todos os itens. */
export async function salvarProposta(
  dados: DadosProposta,
): Promise<RespostaProposta> {
  const r = proposta.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const d = r.data;
  if (!d.cliente_id && d.prospecto.length < 2)
    return { erro: "Informe o nome da empresa ou escolha um cliente." };
  const itens = [];
  for (const i of d.itens) {
    const valor = i.valor === "" ? 0 : lerDinheiro(i.valor);
    if (valor === null || Number.isNaN(valor))
      return {
        erro: `Valor do item "${i.titulo}": use algo como 1500 ou 1.500,50.`,
      };
    const [tipo, vid] = i.vinculo.split(":");
    itens.push({
      titulo: i.titulo,
      descricao: i.descricao,
      inclui: i.inclui.filter(Boolean),
      etapa: i.etapa,
      grupo: i.grupo,
      secoes: i.secoes.filter((x) => x.titulo.trim()),
      prazo: i.prazo,
      incluido: i.incluido,
      formato_id:
        tipo === "formato" && uuid.safeParse(vid).success ? vid : null,
      servico_id:
        tipo === "servico" && uuid.safeParse(vid).success ? vid : null,
      sugestao_id:
        tipo === "sugestao" && uuid.safeParse(vid).success ? vid : null,
      quantidade: i.quantidade,
      periodicidade: i.periodicidade,
      valor_unitario: valor,
    });
  }
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("salvar_proposta", {
    p_id: d.id,
    p_cliente: d.cliente_id,
    p_prospecto: d.prospecto,
    p_contato_nome: d.contato_nome,
    p_contato_email: d.contato_email,
    p_contato_telefone: d.contato_telefone,
    p_titulo: d.titulo,
    p_introducao: d.introducao,
    p_condicoes: d.condicoes,
    p_validade: d.validade,
    p_pagamento: d.pagamento,
    p_itens: itens,
    p_agrupar: d.agrupar_por,
    p_blocos: d.blocos,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(data as string);
  // proposta nova que nasceu de um lead: guarda o vínculo e leva o lead para "proposta"
  if (d.lead_id !== undefined && (d.id || d.lead_id)) {
    const { error: e2 } = await supabase.rpc("ligar_proposta_ao_lead", {
      p_proposta: data as string,
      p_lead: d.lead_id ?? null,
    });
    if (e2) return { erro: traduzirErroBanco(e2), id: data as string };
    revalidatePath("/leads");
  }
  return { ok: "Proposta salva.", id: data as string };
}

const STATUS_MUDAVEIS = z.enum([
  "rascunho",
  "aguardando",
  "enviada",
  "em_alteracao",
]);

/** Muda o status comercial (rascunho, aguardando, enviada, em alteração) e reabre recusadas. */
export async function mudarStatusProposta(
  id: string,
  status: string,
): Promise<EstadoAcao> {
  const i = uuid.safeParse(id);
  const st = STATUS_MUDAVEIS.safeParse(status);
  if (!i.success || !st.success) return { erro: "Proposta inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("mudar_status_proposta", {
    p_id: i.data,
    p_status: st.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(i.data);
  return { ok: "Status atualizado." };
}

/** Cópia em rascunho para outra empresa. */
export async function duplicarProposta(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao & { id?: string }> {
  const id = uuid.safeParse(form.get("id"));
  const nome = String(form.get("prospecto") ?? "").trim();
  if (!id.success) return { erro: "Proposta inválida." };
  if (nome.length < 2) return { erro: "Informe o nome da empresa da cópia." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("duplicar_proposta", {
    p_id: id.data,
    p_prospecto: nome,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  redirect(`/propostas/${data as string}/editar`);
}

/** Aprovar (vira cliente e contrato em rascunho) ou recusar. */
export async function decidirProposta(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  const decisao = z
    .enum(["aprovada", "recusada"])
    .safeParse(form.get("decisao"));
  if (!id.success || !decisao.success) return { erro: "Proposta inválida." };
  const inicio = String(form.get("vigencia_inicio") ?? "");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_proposta", {
    p_id: id.data,
    p_decisao: decisao.data,
    p_motivo: String(form.get("motivo") ?? "").slice(0, 1000),
    p_vigencia_inicio: /^\d{4}-\d{2}-\d{2}$/.test(inicio) ? inicio : null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(id.data);
  return {
    ok:
      decisao.data === "aprovada"
        ? "Proposta aprovada: cliente e contrato em rascunho criados."
        : "Proposta recusada.",
  };
}

/** Proposta já aprovada que ainda não tem contrato (ex.: trazida da Base44): gera cliente e contrato. */
export async function gerarContratoDaProposta(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Proposta inválida." };
  const inicio = String(form.get("vigencia_inicio") ?? "");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("gerar_contrato_da_proposta", {
    p_id: id.data,
    p_vigencia_inicio: /^\d{4}-\d{2}-\d{2}$/.test(inicio) ? inicio : null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar(id.data);
  return { ok: "Cliente e contrato em rascunho criados." };
}

export async function excluirProposta(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Proposta inválida." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("excluir_proposta", { p_id: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  atualizar();
  redirect("/propostas");
}

const novoServico = z.object({
  nome: z
    .string()
    .trim()
    .min(2, "Dê um nome ao serviço.")
    .max(80, "Nome longo demais."),
  descricao: texto(2000),
  inclui: z
    .array(
      z
        .string()
        .trim()
        .max(
          600,
          'Um item de "O que inclui" passou de 600 letras. Divida em linhas menores.',
        ),
    )
    .max(30, 'No máximo 30 linhas em "O que inclui".')
    .default([]),
  valor: z.string().max(20).default(""),
  periodicidade: z.enum(["mensal", "vigencia", "avulso"]),
});

export type RespostaServicoNovo = EstadoAcao & {
  /** "servico": já entrou no catálogo; "sugestao": espera o gestor ou o dono. */
  tipo?: "servico" | "sugestao";
  id?: string;
};

/** Cadastra um serviço na hora da proposta. O comercial sugere; gestor e dono criam direto. */
export async function cadastrarServicoNaProposta(
  dados: z.input<typeof novoServico>,
): Promise<RespostaServicoNovo> {
  const r = novoServico.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  const d = r.data;
  const valor = d.valor === "" ? null : lerDinheiro(d.valor);
  if (valor === undefined || Number.isNaN(valor))
    return { erro: "Valor padrão: use algo como 1500 ou 1.500,50." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("sugerir_servico", {
    p_nome: d.nome,
    p_medida: "peca",
    p_descricao: d.descricao,
    p_inclui: d.inclui.filter(Boolean),
    p_valor: valor,
    p_periodicidade: d.periodicidade,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  const res = data as { tipo: "servico" | "sugestao"; id: string };
  revalidatePath("/configuracoes/servicos");
  return { tipo: res.tipo, id: res.id };
}

const FORMATOS_IMAGEM = /\.(png|jpe?g|webp|gif)$/i;

/** Passo 1 do envio de imagem da proposta: reserva o caminho na pasta de propostas da agência. */
export async function prepararUploadImagemProposta(
  nomeArquivo: string,
): Promise<{ erro?: string; caminho?: string; token?: string }> {
  if (!FORMATOS_IMAGEM.test(nomeArquivo))
    return { erro: "Use imagem PNG, JPG, WebP ou GIF." };
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe")
    return { erro: "Sem permissão para anexar imagens." };
  const caminho = `${ativo.agencia.id}/propostas/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return { erro: "Você não tem permissão para anexar imagens." };
  return { caminho, token: data.token };
}
