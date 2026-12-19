"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { dispararAvisos } from "@/lib/avisos-email";
import { nomeDeArquivoSeguro } from "@/lib/texto";
import { origemDoSite } from "@/lib/site";
import {
  LIMITE_REFERENCIA,
  lerLinks,
  normalizarLink,
  tituloDoLink,
} from "@/lib/referencias";

// Quem pode o quê é decidido pelo banco (RLS e funções). Aqui: validação e mensagens.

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

function pronto(pedido: string, ok: string): EstadoAcao {
  dispararAvisos();
  revalidatePath(`/pedidos/${pedido}`);
  revalidatePath("/pedidos");
  revalidatePath("/");
  revalidatePath("/minha-semana");
  revalidatePath("/clientes", "layout");
  revalidatePath("/contratos");
  revalidatePath("/portal", "layout");
  return { ok };
}

// ---------------------------------------------------------------------------
// Pedido
// ---------------------------------------------------------------------------

const dadosPedido = z.object({
  titulo: z
    .string()
    .trim()
    .min(2, "Título: use pelo menos 2 letras.")
    .max(120, "Título longo demais."),
  briefing: z.string().trim().max(10_000, "Briefing longo demais.").nullable(),
  objetivo: z.string().trim().max(2_000, "Objetivo longo demais.").nullable(),
  prioridade: z.enum(["baixa", "normal", "alta", "urgente"]),
  complexidade: z.enum(["P", "M", "G", "GG"]).nullable(),
  mes_referencia: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês de referência inválido.")
    .nullable(),
  prazo_prometido: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Prazo prometido inválido.")
    .nullable(),
});

function lerPedido(form: FormData) {
  return dadosPedido.safeParse({
    titulo: form.get("titulo"),
    briefing: opcional(form.get("briefing")),
    objetivo: opcional(form.get("objetivo")),
    prioridade: form.get("prioridade") || "normal",
    complexidade: opcional(form.get("complexidade")),
    mes_referencia: opcional(form.get("mes_referencia")),
    prazo_prometido: opcional(form.get("prazo_prometido")),
  });
}

/** Cria o pedido (com os links de referência) e devolve o endereço dele; os arquivos sobem depois, pela tela. */
export async function criarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const cliente = uuid.safeParse(form.get("cliente_id"));
  if (!cliente.success) return { erro: "Escolha o cliente." };
  const r = lerPedido(form);
  if (!r.success) return { erro: r.error.issues[0].message };
  const links = lerLinks(String(form.get("links") ?? ""));
  if (links.invalidos.length)
    return {
      erro: `Estes links não parecem válidos: ${links.invalidos.slice(0, 3).join(", ")}.`,
    };
  if (links.validos.length > 30)
    return { erro: "Use no máximo 30 links por pedido." };
  const tipos = z
    .array(
      z.enum([
        "social",
        "design_digital",
        "design_impresso",
        "design_ambos",
        "video",
        "outros",
      ]),
    )
    .safeParse(form.getAll("tipos"));
  if (!tipos.success) return { erro: "Tipo de peça inválido." };
  const tipoOutro = String(form.get("tipo_outro") ?? "")
    .trim()
    .slice(0, 200);
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("pedidos")
    .insert({
      agencia_id: agencia,
      cliente_id: cliente.data,
      ...r.data,
      tipos_solicitados: tipos.data,
      tipo_outro: tipos.data.includes("outros") && tipoOutro ? tipoOutro : null,
    })
    .select("id")
    .single();
  if (error) return { erro: traduzirErroBanco(error) };
  if (links.validos.length) {
    const { error: erroLinks } = await supabase.from("referencias").insert(
      links.validos.map((url) => ({
        agencia_id: agencia,
        pedido_id: data.id,
        tipo: "link",
        titulo: tituloDoLink(url),
        url,
      })),
    );
    if (erroLinks) {
      revalidatePath("/pedidos");
      return {
        erro: `O pedido foi criado, mas os links não foram salvos: ${traduzirErroBanco(erroLinks)}`,
        link: `/pedidos/${data.id}`,
      };
    }
  }
  revalidatePath("/pedidos");
  revalidatePath("/");
  revalidatePath("/minha-semana");
  dispararAvisos();
  return { ok: "Pedido criado.", link: `/pedidos/${data.id}`, id: data.id };
}

export async function salvarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pedido inválido." };
  const r = lerPedido(form);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { supabase } = await contexto();
  // o prazo oficial só muda por definirPrazoPedido (confirma ou justifica)
  const { prazo_prometido: _prazo, ...dados } = r.data;
  void _prazo;
  const { data, error } = await supabase
    .from("pedidos")
    .update(dados)
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: SEM_PERMISSAO };
  return pronto(id.data, "Pedido salvo.");
}

const linhaTriagem = z.object({
  formato_id: uuid,
  marca_id: uuid.optional(),
  quantidade: z
    .number()
    .int()
    .min(1, "Quantidade: no mínimo 1.")
    .max(50, "Quantidade: no máximo 50 por linha."),
  tipo: z
    .enum([
      "social",
      "design_digital",
      "design_impresso",
      "design_ambos",
      "video",
      "outros",
    ])
    .optional(),
  titulo: z.string().trim().max(120).optional(),
  plataforma: z.string().trim().max(60).optional(),
  data_publicacao: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de publicação inválida.")
    .optional()
    .or(z.literal("")),
});

export async function triarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const contrato = uuid.safeParse(form.get("contrato_id"));
  if (!pedido.success) return { erro: "Pedido inválido." };
  if (!contrato.success) return { erro: "Escolha o contrato." };
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(form.get("pecas") ?? "[]"));
  } catch {
    return { erro: "Linhas de peças inválidas." };
  }
  const linhas = z
    .array(linhaTriagem)
    .min(1, "Adicione pelo menos uma peça.")
    .max(100)
    .safeParse(bruto);
  if (!linhas.success) return { erro: linhas.error.issues[0].message };
  const { supabase } = await contexto();
  const { data, error } = await supabase.rpc("triar_pedido", {
    p_pedido: pedido.data,
    p_contrato: contrato.data,
    p_pecas: linhas.data.map((l) => ({
      ...l,
      data_publicacao: l.data_publicacao || null,
    })),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    `${data} ${data === 1 ? "peça criada" : "peças criadas"}, com as tarefas e a franquia reservada.`,
  );
}

/** Exclui um pedido já cancelado (só dono e gestão; a regra está no banco). */
export async function excluirPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pedido inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("excluir_pedido", { p_pedido: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(id.data, "Pedido excluído.");
}

export async function cancelarPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { erro: "Pedido inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("cancelar_pedido", {
    p_pedido: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    id.data,
    "Pedido cancelado. A franquia reservada foi devolvida.",
  );
}

// ---------------------------------------------------------------------------
// Peças e tarefas
// ---------------------------------------------------------------------------

export async function cancelarPeca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Peça inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("cancelar_peca", { p_peca: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Peça cancelada. A franquia foi devolvida.");
}

/** Desfaz a aprovação do cliente: a peça volta para a etapa de trabalho escolhida. */
export async function reabrirPeca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const etapa = uuid.safeParse(form.get("etapa"));
  const motivo = z
    .string()
    .trim()
    .min(3, "Explique o que precisa mudar.")
    .max(500, "Motivo longo demais (até 500 letras).")
    .safeParse(form.get("motivo"));
  if (!pedido.success || !id.success) return { erro: "Peça inválida." };
  if (!etapa.success)
    return { erro: "Escolha a etapa para onde a peça volta." };
  if (!motivo.success) return { erro: motivo.error.issues[0].message };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("reabrir_peca", {
    p_peca: id.data,
    p_tarefa: etapa.data,
    p_motivo: motivo.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    "Peça reaberta. A etapa escolhida recebeu o aviso.",
  );
}

export async function gerarTarefasDaPeca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Peça inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("gerar_tarefas_da_peca", {
    p_peca: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Tarefas geradas.");
}

export async function concluirTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Tarefa inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("concluir_tarefa", {
    p_tarefa: id.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  const resultado = pronto(pedido.data, "Tarefa concluída.");
  // Aberta no popup da peça: segue para a etapa atual (sem ?etapa, a tela escolhe a que está em andamento).
  const peca = uuid.safeParse(form.get("ir_para_atual"));
  if (peca.success) redirect(`/pedidos/${pedido.data}?peca=${peca.data}`);
  return resultado;
}

/** Exclui uma tarefa em aberto (só dono e gestão; a regra está no banco). */
export async function excluirTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Tarefa inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("excluir_tarefa", { p_tarefa: id.data });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Tarefa excluída.");
}

/** Muda (ou limpa) o prazo de uma tarefa em aberto. */
export async function definirPrazoTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const texto = opcional(form.get("prazo"));
  const prazo = texto
    ? z.string().date("Prazo inválido.").safeParse(texto)
    : null;
  if (!pedido.success || !id.success) return { erro: "Tarefa inválida." };
  if (prazo && !prazo.success) return { erro: "Prazo inválido." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("definir_prazo_tarefa", {
    p_tarefa: id.data,
    p_prazo: prazo?.data ?? null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, prazo ? "Prazo atualizado." : "Prazo removido.");
}

/** O atendimento decide se a prorrogação por falta de aprovação empurra as etapas seguintes. */
export async function decidirProrrogacao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Prorrogação inválida." };
  const aprovar = form.get("aprovar") === "true";
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("decidir_prorrogacao", {
    p_id: id.data,
    p_aprovar: aprovar,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    aprovar
      ? "Datas empurradas. O cliente foi avisado."
      : "Datas mantidas como estavam.",
  );
}

export async function atribuirTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const pessoaTexto = opcional(form.get("pessoa_id"));
  const pessoa = pessoaTexto ? uuid.safeParse(pessoaTexto) : null;
  if (!pedido.success || !id.success || (pessoa && !pessoa.success))
    return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("atribuir_tarefa", {
    p_tarefa: id.data,
    p_pessoa: pessoa?.data ?? null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    pessoa ? "Responsável definido." : "Responsável removido.",
  );
}

/** O atendimento confirma o prazo sugerido pelo cliente ou defende outro, com justificativa. */
export async function definirPrazoPedido(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const prazo = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .safeParse(form.get("prazo"));
  if (!pedido.success) return { erro: "Pedido inválido." };
  if (!prazo.success) return { erro: "Informe o prazo." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("definir_prazo_pedido", {
    p_pedido: pedido.data,
    p_prazo: prazo.data,
    p_justificativa: opcional(form.get("justificativa")),
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Prazo definido. O cliente foi avisado.");
}

/** Passa a triagem do pedido para outra pessoa (ou volta ao responsável padrão, se vier vazio). */
export async function reatribuirTriagem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const pessoaTexto = opcional(form.get("pessoa_id"));
  const pessoa = pessoaTexto ? uuid.safeParse(pessoaTexto) : null;
  if (!pedido.success || (pessoa && !pessoa.success))
    return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("reatribuir_triagem", {
    p_pedido: pedido.data,
    p_pessoa: pessoa?.data ?? null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Triagem passada.");
}

export async function devolverTarefa(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const motivo = z
    .string()
    .trim()
    .min(3, "Explique o motivo da devolução.")
    .max(500, "Motivo longo demais (até 500 letras).")
    .safeParse(form.get("motivo"));
  if (!pedido.success || !id.success) return { erro: "Tarefa inválida." };
  if (!motivo.success) return { erro: motivo.error.issues[0].message };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("devolver_tarefa", {
    p_tarefa: id.data,
    p_motivo: motivo.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Peça devolvida para a etapa anterior.");
}

// ---------------------------------------------------------------------------
// Briefing e conteúdo da peça
// ---------------------------------------------------------------------------

const CAMPOS_DO_BRIEFING = [
  "objetivo",
  "publico",
  "mensagem_principal",
  "headline",
  "texto_card",
  "chamada_acao",
  "referencias",
  "observacoes",
] as const;

/** Salva o briefing (seção "briefing") ou o conteúdo escrito (seção "conteudo") da peça. */
export async function salvarBriefing(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const peca = uuid.safeParse(form.get("peca_id"));
  const secao = z.enum(["briefing", "conteudo"]).safeParse(form.get("secao"));
  if (!pedido.success || !peca.success || !secao.success)
    return { erro: "Dados inválidos." };
  const campos: Record<string, string> = {};
  if (secao.data === "conteudo") {
    const conteudo = String(form.get("conteudo") ?? "").trim();
    if (conteudo.length > 20_000)
      return { erro: "Conteúdo longo demais (até 20.000 letras)." };
    campos.conteudo = conteudo;
  } else {
    for (const chave of CAMPOS_DO_BRIEFING) {
      const valor = String(form.get(chave) ?? "").trim();
      if (valor.length > 3000)
        return { erro: "Cada campo do briefing aceita até 3.000 letras." };
      campos[chave] = valor;
    }
  }
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("salvar_briefing", {
    p_peca: peca.data,
    p_campos: campos,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  // O texto escrito na etapa de conteúdo é a legenda do post: a prévia "como vai ficar postado" usa o mesmo texto.
  if (secao.data === "conteudo") {
    await supabase.rpc("definir_legenda_peca", {
      p_peca: peca.data,
      p_legenda: campos.conteudo.slice(0, 2200),
    });
  }
  return pronto(
    pedido.data,
    secao.data === "conteudo" ? "Legenda salva." : "Briefing salvo.",
  );
}

// ---------------------------------------------------------------------------
// Referências: links e arquivos do pedido ou da peça
// ---------------------------------------------------------------------------

/** Passo 1 do envio de arquivo de referência: reserva o caminho na pasta do pedido. */
export async function prepararUploadReferencia(
  pedido: string,
  nomeArquivo: string,
): Promise<UploadVersao> {
  if (!uuid.safeParse(pedido).success) return { erro: "Pedido inválido." };
  const { supabase, agencia } = await contexto();
  const { data: p } = await supabase
    .from("pedidos")
    .select("id, cliente_id, estado")
    .eq("id", pedido)
    .maybeSingle();
  if (!p) return { erro: "Pedido não encontrado." };
  if (p.estado === "concluido" || p.estado === "cancelado")
    return { erro: "Este pedido está encerrado." };
  const caminho = `${agencia}/pedidos/${p.cliente_id}/${pedido}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return {
      erro: "Você não tem permissão para anexar arquivos neste pedido.",
    };
  return { caminho, token: data.token };
}

const arquivoRefSchema = z.object({
  pedido_id: uuid,
  peca_id: uuid.nullable(),
  caminho: z.string().min(10),
  nome: z.string().trim().min(1).max(200),
  tamanho: z.coerce
    .number()
    .int()
    .min(0)
    .max(LIMITE_REFERENCIA, "Arquivo maior que 50 MB."),
  tipo_mime: z.string().max(120).nullable(),
});

/** Passo 2: depois do envio ao Storage, registra o arquivo como referência. */
export async function registrarReferenciaArquivo(
  dados: z.input<typeof arquivoRefSchema>,
): Promise<EstadoAcao> {
  const r = arquivoRefSchema.safeParse(dados);
  if (!r.success)
    return {
      erro: r.error.issues[0]?.message ?? "Dados do arquivo inválidos.",
    };
  const { supabase, agencia } = await contexto();
  const { error } = await supabase.from("referencias").insert({
    agencia_id: agencia,
    pedido_id: r.data.pedido_id,
    peca_id: r.data.peca_id,
    tipo: "arquivo",
    titulo: r.data.nome,
    caminho: r.data.caminho,
    tamanho: r.data.tamanho,
    tipo_mime: r.data.tipo_mime,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(r.data.pedido_id, "Arquivo anexado.");
}

export async function adicionarLinks(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const pecaTexto = opcional(form.get("peca_id"));
  const peca = pecaTexto ? uuid.safeParse(pecaTexto) : null;
  if (!pedido.success || (peca && !peca.success))
    return { erro: "Dados inválidos." };
  const links = lerLinks(String(form.get("links") ?? ""));
  if (!links.validos.length && !links.invalidos.length)
    return { erro: "Cole pelo menos um link." };
  if (links.invalidos.length)
    return { erro: `Este link não parece válido: ${links.invalidos[0]}.` };
  if (links.validos.length > 30)
    return { erro: "Adicione no máximo 30 links de uma vez." };
  const titulo =
    normalizarLink(links.validos[0]) && links.validos.length === 1
      ? opcional(form.get("titulo"))
      : null;
  const { supabase, agencia } = await contexto();
  const { error } = await supabase.from("referencias").insert(
    links.validos.map((url) => ({
      agencia_id: agencia,
      pedido_id: pedido.data,
      peca_id: peca?.data ?? null,
      tipo: "link",
      titulo: (titulo ?? tituloDoLink(url)).slice(0, 200),
      url,
    })),
  );
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    links.validos.length === 1
      ? "Link adicionado."
      : `${links.validos.length} links adicionados.`,
  );
}

export async function removerReferencia(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Referência inválida." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("referencias")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length)
    return {
      erro: "Só quem anexou (ou a gestão e o atendimento) pode remover.",
    };
  return pronto(pedido.data, "Referência removida.");
}

// ---------------------------------------------------------------------------
// Versões da peça
// ---------------------------------------------------------------------------

export type UploadVersao = { erro?: string; caminho?: string; token?: string };

/** Passo 1: confere a peça, reserva o caminho e devolve um token de envio direto ao Storage. */
export async function prepararUploadVersao(
  peca: string,
  nomeArquivo: string,
): Promise<UploadVersao> {
  if (!uuid.safeParse(peca).success) return { erro: "Peça inválida." };
  const { supabase, agencia } = await contexto();
  const { data: p } = await supabase
    .from("pecas")
    .select("id, pedido_id")
    .eq("id", peca)
    .maybeSingle();
  if (!p) return { erro: "Peça não encontrada." };
  const { data: pedido } = await supabase
    .from("pedidos")
    .select("cliente_id")
    .eq("id", p.pedido_id)
    .maybeSingle();
  if (!pedido) return { erro: "Pedido não encontrado." };
  const caminho = `${agencia}/pecas/${pedido.cliente_id}/${peca}/${randomUUID()}-${nomeDeArquivoSeguro(nomeArquivo)}`;
  const { data, error } = await supabase.storage
    .from("arquivos")
    .createSignedUploadUrl(caminho);
  if (error || !data)
    return { erro: "Você não tem permissão para enviar arquivos desta peça." };
  return { caminho, token: data.token };
}

const versaoSchema = z.object({
  pedido_id: uuid,
  peca_id: uuid,
  caminho: z.string().min(10),
  nome: z.string().trim().min(1).max(200),
  tamanho: z.coerce.number().int().min(0),
  tipo_mime: z.string().max(120).nullable(),
  observacao: z
    .string()
    .trim()
    .max(1000, "Observação longa demais (até 1000 letras).")
    .nullable(),
});

/** Passo 2: depois do envio, registra a versão na peça. */
export async function registrarVersao(
  dados: z.input<typeof versaoSchema>,
): Promise<EstadoAcao> {
  const r = versaoSchema.safeParse(dados);
  if (!r.success)
    return {
      erro: r.error.issues[0]?.message ?? "Dados do arquivo inválidos.",
    };
  const { pedido_id, ...versao } = r.data;
  const { supabase, agencia } = await contexto();
  const { data, error } = await supabase
    .from("versoes")
    .insert({
      agencia_id: agencia,
      ...versao,
      observacao: versao.observacao || null,
    })
    .select("id")
    .single();
  if (error || !data) return { erro: traduzirErroBanco(error) };
  return { ...pronto(pedido_id, "Versão enviada."), id: data.id as string };
}

/** Acrescenta mais um arquivo (página do carrossel, próximo story…) a uma versão que acabou de ser enviada. */
export async function anexarArquivoVersao(dados: {
  pedido_id: string;
  versao_id: string;
  caminho: string;
  nome: string;
  tamanho: number;
  tipo_mime: string | null;
}): Promise<EstadoAcao> {
  if (!uuid.safeParse(dados.versao_id).success)
    return { erro: "Versão inválida." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("anexar_arquivo_versao", {
    p_versao: dados.versao_id,
    p_caminho: dados.caminho,
    p_nome: dados.nome.slice(0, 200),
    p_tamanho: dados.tamanho,
    p_tipo_mime: dados.tipo_mime ?? undefined,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(dados.pedido_id, "Arquivo acrescentado.");
}

export async function descartarVersao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Versão inválida." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("versoes")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length)
    return { erro: "Só dá para descartar uma versão que ainda é interna." };
  return pronto(pedido.data, "Versão descartada.");
}

/** A gestão decide em nome do cliente (o cliente decide pelo portal). */
export async function decidirVersao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const decisao = z.enum(["aprovar", "ajuste"]).safeParse(form.get("decisao"));
  const comentario = z
    .string()
    .trim()
    .max(1000, "Comentário longo demais (até 1000 letras).")
    .safeParse(form.get("comentario") ?? "");
  if (!pedido.success || !id.success || !decisao.success)
    return { erro: "Dados inválidos." };
  if (!comentario.success) return { erro: comentario.error.issues[0].message };
  if (decisao.data === "ajuste" && comentario.data.length < 3)
    return { erro: "Explique o que precisa ser ajustado." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("decidir_versao", {
    p_versao: id.data,
    p_decisao: decisao.data,
    p_comentario: comentario.data || undefined,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(
    pedido.data,
    decisao.data === "aprovar"
      ? "Versão aprovada."
      : "Ajuste pedido: a peça voltou para a produção.",
  );
}

// ---------------------------------------------------------------------------
// Comentários da peça
// ---------------------------------------------------------------------------

export async function removerComentario(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  if (!pedido.success || !id.success) return { erro: "Comentário inválido." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("comentarios")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length)
    return {
      erro: "Só quem escreveu (ou a gestão) pode remover o comentário.",
    };
  return pronto(pedido.data, "Comentário removido.");
}

// ---------------------------------------------------------------------------
// Comentários em cima da arte
// ---------------------------------------------------------------------------

const anotacaoSchema = z.object({
  pedido_id: uuid,
  versao_id: uuid,
  arquivo_id: uuid.optional(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  texto: z
    .string()
    .trim()
    .min(1, "Escreva o comentário.")
    .max(2000, "Comentário longo demais (máximo 2.000 letras)."),
});

/** Marca um ponto da arte (x e y em %) com um comentário. */
export async function anotarArte(
  dados: z.input<typeof anotacaoSchema>,
): Promise<EstadoAcao> {
  const r = anotacaoSchema.safeParse(dados);
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Comentário inválido." };
  const { pedido_id, ...nota } = r.data;
  const { supabase, agencia } = await contexto();
  const { error } = await supabase.from("anotacoes").insert({
    agencia_id: agencia,
    ...nota,
    arquivo_id: nota.arquivo_id ?? null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido_id, "Comentário enviado.");
}

const decisaoAnotacao = z.object({
  pedido_id: uuid,
  id: uuid,
  resolvida: z.boolean().optional(),
});

export async function resolverAnotacao(
  dados: z.input<typeof decisaoAnotacao>,
): Promise<EstadoAcao> {
  const r = decisaoAnotacao.safeParse(dados);
  if (!r.success) return { erro: "Comentário inválido." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("anotacoes")
    .update({
      resolvida_em: r.data.resolvida ? new Date().toISOString() : null,
    })
    .eq("id", r.data.id)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length) return { erro: "Comentário não encontrado." };
  return pronto(r.data.pedido_id, "Comentário atualizado.");
}

export async function removerAnotacao(
  dados: z.input<typeof decisaoAnotacao>,
): Promise<EstadoAcao> {
  const r = decisaoAnotacao.safeParse(dados);
  if (!r.success) return { erro: "Comentário inválido." };
  const { supabase } = await contexto();
  const { data, error } = await supabase
    .from("anotacoes")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", r.data.id)
    .select("id");
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data?.length)
    return {
      erro: "Só quem escreveu (ou a gestão) pode remover o comentário.",
    };
  return pronto(r.data.pedido_id, "Comentário removido.");
}

/** Define (ou limpa) o tema editorial de uma peça. A regra de quem pode está no banco. */
export async function definirTemaPeca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const peca = uuid.safeParse(form.get("peca_id"));
  const texto = opcional(form.get("tema_id"));
  const tema = texto ? uuid.safeParse(texto) : null;
  if (!pedido.success || !peca.success || (tema && !tema.success))
    return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("definir_tema_peca", {
    p_peca: peca.data,
    p_tema: tema?.success ? tema.data : null,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath("/producao");
  return pronto(pedido.data, "Tema da peça salvo.");
}

// ---------------------------------------------------------------------------
// Link de aprovação (o cliente aprova sem login)
// ---------------------------------------------------------------------------

export type EstadoLinkAprovacao = {
  erro?: string;
  link?: string;
  revogados?: boolean;
};

/** Gera um link novo para a peça. O código só aparece agora: depois só o hash fica guardado. */
export async function gerarLinkAprovacao(
  _: EstadoLinkAprovacao,
  form: FormData,
): Promise<EstadoLinkAprovacao> {
  const peca = uuid.safeParse(form.get("peca_id"));
  if (!peca.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { data, error } = await supabase.rpc("criar_link_aprovacao", {
    p_peca: peca.data,
  });
  if (error || typeof data !== "string")
    return { erro: traduzirErroBanco(error) };
  return { link: `${await origemDoSite()}/aprovar/${data}` };
}

/** Cancela todos os links ainda abertos da peça. */
export async function revogarLinksAprovacao(
  _: EstadoLinkAprovacao,
  form: FormData,
): Promise<EstadoLinkAprovacao> {
  const peca = uuid.safeParse(form.get("peca_id"));
  if (!peca.success) return { erro: "Dados inválidos." };
  const { supabase } = await contexto();
  const { error } = await supabase
    .from("links_aprovacao")
    .update({ revogado_em: new Date().toISOString() })
    .eq("peca_id", peca.data)
    .is("revogado_em", null);
  if (error) return { erro: traduzirErroBanco(error) };
  return { revogados: true };
}

/** Legenda do post: aparece na prévia "como postado" que o cliente vê ao aprovar. */
export async function salvarLegendaPeca(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const pedido = uuid.safeParse(form.get("pedido_id"));
  const id = uuid.safeParse(form.get("id"));
  const legenda = z
    .string()
    .max(2200, "A legenda aceita até 2.200 caracteres.")
    .safeParse(form.get("legenda") ?? "");
  if (!pedido.success || !id.success) return { erro: "Peça inválida." };
  if (!legenda.success) return { erro: legenda.error.issues[0].message };
  const { supabase } = await contexto();
  const { error } = await supabase.rpc("definir_legenda_peca", {
    p_peca: id.data,
    p_legenda: legenda.data,
  });
  if (error) return { erro: traduzirErroBanco(error) };
  return pronto(pedido.data, "Legenda salva.");
}
