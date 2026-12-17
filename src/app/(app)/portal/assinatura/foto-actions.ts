"use server";

import { randomUUID } from "node:crypto";
import {
  BUCKET_FOTOS_ASSINATURA, caminhoFotoDaAssinatura, prepararFotoDaAssinatura, urlFotoDaAssinatura,
} from "@/lib/assinatura-foto";
import { erroDaFotoDaAssinatura } from "@/lib/assinatura-foto-formato";
import { assinaturaDoPortal } from "@/lib/assinatura-portal";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/servico";

export async function atualizarFotoDaAssinatura(contexto: string, form: FormData) {
  const assinatura = await assinaturaDoPortal();
  const segredo = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (assinatura.estado !== "disponivel" || assinatura.contexto !== contexto || !segredo) {
    return { erro: "A foto da assinatura está indisponível para esta empresa." };
  }

  const caminho = caminhoFotoDaAssinatura(assinatura.referenciaFoto);
  if (form.get("operacao") === "remover") {
    const banco = criarClienteServico();
    const resultado = await banco?.storage.from(BUCKET_FOTOS_ASSINATURA).remove([caminho]);
    if (!resultado || resultado.error) return { erro: "Não foi possível remover a foto. Tente novamente." };
    return { foto: null };
  }

  const foto = form.get("foto");
  if (!(foto instanceof File)) return { erro: "Escolha uma foto para enviar." };
  const erroFoto = erroDaFotoDaAssinatura(foto);
  if (erroFoto) return { erro: erroFoto };
  let png: Buffer;
  try {
    png = await prepararFotoDaAssinatura(Buffer.from(await foto.arrayBuffer()));
  } catch {
    return { erro: "Não foi possível abrir essa foto. Escolha outra imagem JPG, PNG ou WebP." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.storage.from(BUCKET_FOTOS_ASSINATURA).upload(caminho, png, {
    contentType: "image/png", upsert: true, cacheControl: "0",
  });
  if (error) return { erro: "Não foi possível enviar a foto. Tente novamente." };
  return { foto: `${urlFotoDaAssinatura(assinatura.origem, assinatura.referenciaFoto, segredo)}?v=${randomUUID()}` };
}
