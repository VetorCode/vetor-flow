import "server-only";
import { z } from "zod";
import { camposInstitucionais } from "@/lib/assinatura-email";
import { fundoDaAssinatura, LAYOUTS_ASSINATURA, TEXTURAS_ASSINATURA } from "@/lib/assinatura-modelo";

/** Confere o visual e os textos enviados pela tela, iguais para o modelo do portal e para a fila. */
export function lerVisual(form: FormData, siteDaFicha: string | null) {
  const campos = camposInstitucionais.safeParse({
    site: siteDaFicha ?? "",
    logo_url: form.get("logo_url"),
    rodape: form.get("rodape"),
  });
  if (!campos.success) return { erro: campos.error.issues[0].message };
  const fundo = form.get("fundo_modelo");
  const textura = z.enum(TEXTURAS_ASSINATURA).safeParse(form.get("textura_modelo"));
  if (typeof fundo !== "string" || fundoDaAssinatura(fundo) !== fundo || !textura.success) {
    return { erro: "Escolha um fundo e uma textura válidos." };
  }
  const layout = z.enum(LAYOUTS_ASSINATURA).safeParse(form.get("layout_modelo"));
  const destaque = z.union([z.literal(""), z.string().regex(/^#[0-9a-f]{6}$/)]).safeParse(form.get("cor_destaque"));
  if (!layout.success || !destaque.success) return { erro: "Escolha um modelo e uma cor de destaque válidos." };
  return { visual: { ...campos.data, fundo, textura: textura.data, layout: layout.data, destaque: destaque.data } };
}
