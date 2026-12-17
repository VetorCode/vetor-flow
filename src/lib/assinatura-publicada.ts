import { z } from "zod";
import { renderizarAssinatura } from "@/lib/assinatura-email";
import { LAYOUTS_ASSINATURA, TEXTURAS_ASSINATURA, usaTextura } from "@/lib/assinatura-modelo";

export const BUCKET_ASSINATURAS = "assinaturas";

const hex = z.string().regex(/^#[0-9a-f]{6}$/);

/** Cópia fechada do que foi publicado: mudar o kit ou o modelo depois não altera a fila. */
export const conteudoPublicado = z.object({
  empresa: z.string(),
  site: z.string(),
  logo_url: z.string(),
  localizacao: z.string(),
  rodape: z.string(),
  redes: z.record(z.string(), z.unknown()),
  layout: z.enum(LAYOUTS_ASSINATURA),
  cor: hex,
  fundo: hex,
  textura: z.enum(TEXTURAS_ASSINATURA),
  proporcaoDoLogo: z.number().positive().nullable(),
  imagens: z.object({ foto: z.boolean(), logo: z.boolean(), icone: z.boolean() }),
});
export type ConteudoPublicado = z.output<typeof conteudoPublicado>;

export type PessoaPublicada = { nome: string; email: string; cargo: string; departamento: string; telefone: string };

export function pastaDaAssinatura(cliente: string, assinatura: string) {
  return `${cliente}/${assinatura}`;
}

/** Monta o HTML com todas as imagens no endereço público e permanente da assinatura. */
export function renderizarPublicada(conteudo: ConteudoPublicado, pessoa: PessoaPublicada, pasta: string, supabaseUrl: string) {
  const base = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET_ASSINATURAS}/${pasta}`;
  const { empresa, redes, imagens, textura, site, logo_url, localizacao, rodape } = conteudo;
  return renderizarAssinatura(empresa, { site, logo_url, localizacao, rodape }, pessoa, redes, {
    cor: conteudo.cor,
    layout: conteudo.layout,
    fundoModelo: conteudo.fundo,
    proporcaoDoLogo: conteudo.proporcaoDoLogo,
    foto: imagens.foto ? `${base}/foto.png` : null,
    logo: imagens.logo ? `${base}/logo.png` : null,
    icone: imagens.icone ? `${base}/icone.png` : null,
    textura: textura !== "nenhuma" && usaTextura(conteudo.layout)
      ? { url: `${base}/textura.png`, repetida: textura === "padrao" } : null,
    pastaDosIcones: base,
  });
}
