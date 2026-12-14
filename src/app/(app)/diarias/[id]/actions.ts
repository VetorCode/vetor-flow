"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { criarClienteServidor } from "@/lib/supabase/server";

const uuid = z.string().uuid();
const texto120 = z.string().trim().max(120, "Aceita até 120 letras.");

async function chamar(
  diaria: string,
  rpc: string,
  args: Record<string, unknown>,
  ok: string,
): Promise<EstadoAcao> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc(rpc, args);
  if (error) return { erro: traduzirErroBanco(error) };
  revalidatePath(`/diarias/${diaria}`);
  return { ok };
}

function idOpcional(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s || null;
}

export async function salvarEquipe(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      id: uuid.nullable(),
      funcao: z
        .string()
        .trim()
        .min(2, "Informe a função.")
        .max(80, "A função aceita até 80 letras."),
      nome: texto120,
      contato: texto120,
    })
    .safeParse({
      diaria: form.get("diaria"),
      id: idOpcional(form.get("id")),
      funcao: form.get("funcao"),
      nome: form.get("nome") ?? "",
      contato: form.get("contato") ?? "",
    });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  return chamar(
    r.data.diaria,
    "salvar_equipe_diaria",
    {
      p_diaria: r.data.diaria,
      p_id: r.data.id,
      p_funcao: r.data.funcao,
      p_nome: r.data.nome || null,
      p_contato: r.data.contato || null,
    },
    "Equipe atualizada.",
  );
}

export async function salvarChecklist(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      item: z
        .string()
        .trim()
        .min(2, "Descreva o item.")
        .max(200, "O item aceita até 200 letras."),
      categoria: z.enum(["equipamento", "documentos", "logistica", "pos"]),
    })
    .safeParse({
      diaria: form.get("diaria"),
      item: form.get("item"),
      categoria: form.get("categoria") || "equipamento",
    });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  return chamar(
    r.data.diaria,
    "salvar_checklist_diaria",
    {
      p_diaria: r.data.diaria,
      p_id: null,
      p_item: r.data.item,
      p_categoria: r.data.categoria,
    },
    "Item adicionado.",
  );
}

export async function salvarBroll(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      descricao: z
        .string()
        .trim()
        .min(2, "Descreva a cena.")
        .max(300, "A cena aceita até 300 letras."),
      categoria: z.enum([
        "drone",
        "detalhe",
        "wide",
        "entrevista",
        "timelapse",
        "natureza",
        "maquina",
      ]),
      prioridade: z.enum(["alta", "media", "baixa"]),
    })
    .safeParse({
      diaria: form.get("diaria"),
      descricao: form.get("descricao"),
      categoria: form.get("categoria") || "detalhe",
      prioridade: form.get("prioridade") || "media",
    });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  return chamar(
    r.data.diaria,
    "salvar_broll_diaria",
    {
      p_diaria: r.data.diaria,
      p_id: null,
      p_descricao: r.data.descricao,
      p_categoria: r.data.categoria,
      p_prioridade: r.data.prioridade,
    },
    "Cena adicionada.",
  );
}

export async function salvarRoteiro(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      id: uuid.nullable(),
      titulo: z
        .string()
        .trim()
        .min(2, "Dê um título ao roteiro.")
        .max(160, "O título aceita até 160 letras."),
      conteudo: z.string().max(20000, "O roteiro passa de 20.000 letras."),
    })
    .safeParse({
      diaria: form.get("diaria"),
      id: idOpcional(form.get("id")),
      titulo: form.get("titulo"),
      conteudo: form.get("conteudo") ?? "",
    });
  if (!r.success)
    return { erro: r.error.issues[0]?.message ?? "Confira os dados." };
  return chamar(
    r.data.diaria,
    "salvar_roteiro_diaria",
    {
      p_diaria: r.data.diaria,
      p_id: r.data.id,
      p_titulo: r.data.titulo,
      p_conteudo: r.data.conteudo || null,
    },
    "Roteiro salvo.",
  );
}

/** Marca como feito (checklist) ou gravado (B-roll e roteiro). */
export async function marcarItem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      tipo: z.enum(["checklist", "broll", "roteiro"]),
      id: uuid,
      feito: z.enum(["true", "false"]),
    })
    .safeParse({
      diaria: form.get("diaria"),
      tipo: form.get("tipo"),
      id: form.get("id"),
      feito: form.get("feito"),
    });
  if (!r.success) return { erro: "Item inválido." };
  return chamar(
    r.data.diaria,
    "marcar_item_diaria",
    { p_tipo: r.data.tipo, p_id: r.data.id, p_feito: r.data.feito === "true" },
    "Atualizado.",
  );
}

export async function excluirItem(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({
      diaria: uuid,
      tipo: z.enum(["equipe", "checklist", "broll", "roteiro"]),
      id: uuid,
    })
    .safeParse({
      diaria: form.get("diaria"),
      tipo: form.get("tipo"),
      id: form.get("id"),
    });
  if (!r.success) return { erro: "Item inválido." };
  return chamar(
    r.data.diaria,
    "excluir_item_diaria",
    { p_tipo: r.data.tipo, p_id: r.data.id },
    "Removido.",
  );
}

export async function aplicarChecklistPadrao(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const d = uuid.safeParse(form.get("diaria"));
  if (!d.success) return { erro: "Diária inválida." };
  return chamar(
    d.data,
    "checklist_padrao_diaria",
    { p_diaria: d.data },
    "Checklist padrão adicionado.",
  );
}

export async function copiarEquipe(
  _: EstadoAcao,
  form: FormData,
): Promise<EstadoAcao> {
  const r = z
    .object({ diaria: uuid, origem: uuid })
    .safeParse({ diaria: form.get("diaria"), origem: form.get("origem") });
  if (!r.success) return { erro: "Escolha de qual diária copiar." };
  return chamar(
    r.data.diaria,
    "copiar_equipe_diaria",
    { p_origem: r.data.origem, p_destino: r.data.diaria },
    "Equipe copiada.",
  );
}
