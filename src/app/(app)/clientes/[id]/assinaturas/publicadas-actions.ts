"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { texturasDaAssinatura } from "@/lib/assinatura-arte";
import { dadosProfissionais, LIMITE_DO_GMAIL } from "@/lib/assinatura-email";
import { prepararFotoDaAssinatura } from "@/lib/assinatura-foto";
import { erroDaFotoDaAssinatura } from "@/lib/assinatura-foto-formato";
import { iconeColorido } from "@/lib/assinatura-icones";
import { baixarDoKit, identidadeDaAssinatura } from "@/lib/assinatura-kit";
import { usaTextura } from "@/lib/assinatura-modelo";
import {
  BUCKET_ASSINATURAS, pastaDaAssinatura, renderizarPublicada, type ConteudoPublicado,
} from "@/lib/assinatura-publicada";
import { traduzirErroBanco, type EstadoAcao } from "@/lib/erros-banco";
import { supabaseEnv } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente } from "../../dados";
import { acessoAssinatura } from "./acesso";
import { lerVisual } from "./visual";

const SEM_PERMISSAO = { erro: "Você não tem permissão para configurar a assinatura desta empresa." };

const imagemDoKit = (bytes: Buffer, largura: number, altura: number) => sharp(bytes, { limitInputPixels: 16_000_000 })
  .resize(largura, altura, { fit: "inside", withoutEnlargement: true })
  .png()
  .toBuffer({ resolveWithObject: true });

export async function publicarAssinatura(clienteId: string, form: FormData): Promise<EstadoAcao> {
  if (!z.uuid().safeParse(clienteId).success) return { erro: "Não foi possível identificar a empresa." };
  const { cliente, agencia, podeEditar } = await carregarCliente(clienteId);
  if (!podeEditar || await acessoAssinatura(cliente.id) !== "editar") return SEM_PERMISSAO;
  return publicarNaFila({ cliente, agencia }, form, [`/clientes/${cliente.id}/assinaturas`]);
}

/** Publica uma assinatura na fila da empresa. Quem chama já conferiu a permissão (o RLS confere de novo). */
export async function publicarNaFila(
  { cliente, agencia }: {
    cliente: { id: string; nome: string; site: string | null; localizacao: string | null; redes: Record<string, unknown> | null };
    agencia: string;
  },
  form: FormData,
  telasParaAtualizar: string[],
): Promise<EstadoAcao> {
  const lida = dadosProfissionais.safeParse(Object.fromEntries(
    ["nome", "email", "cargo", "departamento", "telefone"].map((campo) => [campo, form.get(campo)]),
  ));
  if (!lida.success) return { erro: lida.error.issues[0].message };
  const { nome, email, cargo, departamento, telefone } = lida.data;
  const pessoa = { nome, email, cargo, departamento, telefone };
  const { visual, erro } = lerVisual(form, cliente.site);
  if (!visual) return { erro };

  const imagens = new Map<string, Buffer>();
  const foto = form.get("foto");
  if (foto instanceof File) {
    const erroFoto = erroDaFotoDaAssinatura(foto);
    if (erroFoto) return { erro: erroFoto };
    try {
      imagens.set("foto", await prepararFotoDaAssinatura(Buffer.from(await foto.arrayBuffer()), true));
    } catch {
      return { erro: "Não foi possível abrir essa foto. Escolha outra imagem JPG, PNG ou WebP." };
    }
  }

  const supabase = await criarClienteServidor();
  const kit = await identidadeDaAssinatura(supabase, agencia, cliente.id);
  const [logo, icone] = await Promise.all([
    baixarDoKit(supabase, kit.logo?.caminho), baixarDoKit(supabase, kit.icone?.caminho),
  ]);
  if ((kit.logo && !logo) || (kit.icone && !icone)) {
    return { erro: "Não foi possível carregar o kit de marca. Tente publicar de novo." };
  }

  let proporcaoDoLogo: number | null = null;
  const textura = icone && usaTextura(visual.layout) ? visual.textura : "nenhuma";
  try {
    if (logo) {
      const { data, info } = await imagemDoKit(logo, 440, 176);
      imagens.set("logo", data);
      proporcaoDoLogo = info.width / info.height;
    }
    if (icone && visual.layout === "minimo") imagens.set("icone", (await imagemDoKit(icone, 96, 96)).data);
    if (icone && textura !== "nenhuma") imagens.set("textura", (await texturasDaAssinatura(icone, kit.cor))[textura]);
  } catch {
    return { erro: "Não foi possível preparar o logo do kit de marca. Confira os arquivos na aba Marca." };
  }

  const conteudo: ConteudoPublicado = {
    empresa: cliente.nome,
    site: visual.site,
    logo_url: logo ? "" : visual.logo_url,
    localizacao: cliente.localizacao ?? "",
    rodape: visual.rodape,
    redes: cliente.redes ?? {},
    layout: visual.layout,
    cor: visual.destaque || kit.cor,
    fundo: visual.fundo,
    textura,
    proporcaoDoLogo,
    imagens: { foto: imagens.has("foto"), logo: imagens.has("logo"), icone: imagens.has("icone") },
  };

  const id = randomUUID();
  const pasta = pastaDaAssinatura(cliente.id, id);
  const { html, icones, corDosIcones } = renderizarPublicada(conteudo, pessoa, pasta, supabaseEnv().url);
  if (html.length > LIMITE_DO_GMAIL) {
    return { erro: "A assinatura passou do tamanho que o Gmail aceita. Encurte o rodapé ou o endereço e publique de novo." };
  }
  for (const icone of icones) imagens.set(icone, await iconeColorido(`${icone}.png`, corDosIcones));

  // As imagens sobem antes da linha: assinatura na fila nunca aponta para imagem que não existe.
  const envios = await Promise.all([...imagens].map(([arquivo, png]) =>
    supabase.storage.from(BUCKET_ASSINATURAS).upload(`${pasta}/${arquivo}.png`, png, {
      contentType: "image/png", cacheControl: "31536000",
    })));
  if (envios.some(({ error }) => error)) return { erro: "Não foi possível hospedar as imagens. Tente publicar de novo." };

  const { error } = await supabase.from("assinaturas_publicadas")
    .insert({ id, agencia_id: agencia, cliente_id: cliente.id, ...pessoa, conteudo });
  if (error) return { erro: traduzirErroBanco(error) };

  // Em lote, a tela atualiza a fila uma vez só, no fim.
  if (form.get("lote") !== "1") for (const tela of telasParaAtualizar) revalidatePath(tela);
  return { ok: `Assinatura de ${nome} publicada.`, id };
}

export async function retirarAssinatura(clienteId: string, assinatura: string): Promise<EstadoAcao> {
  if (!z.uuid().safeParse(clienteId).success || !z.uuid().safeParse(assinatura).success) {
    return { erro: "Não foi possível identificar a assinatura." };
  }
  const { cliente, agencia, podeEditar } = await carregarCliente(clienteId);
  if (!podeEditar || await acessoAssinatura(cliente.id) !== "editar") return SEM_PERMISSAO;

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("assinaturas_publicadas")
    .update({ excluido_em: new Date().toISOString() })
    .eq("id", assinatura).eq("agencia_id", agencia).eq("cliente_id", cliente.id).is("excluido_em", null)
    .select("id").maybeSingle();
  if (error) return { erro: traduzirErroBanco(error) };
  if (!data) return { erro: "Essa assinatura já saiu da fila." };
  revalidatePath(`/clientes/${cliente.id}/assinaturas`);
  return { ok: "Assinatura retirada da fila." };
}
