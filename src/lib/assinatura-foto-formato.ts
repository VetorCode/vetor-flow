export const TIPOS_FOTO_ASSINATURA = ["image/jpeg", "image/png", "image/webp"];
export const LIMITE_FOTO_ASSINATURA = 3 * 1024 * 1024;

export function erroDaFotoDaAssinatura(foto: File) {
  if (!TIPOS_FOTO_ASSINATURA.includes(foto.type) || foto.size === 0) {
    return "Escolha uma imagem JPG, PNG ou WebP.";
  }
  if (foto.size > LIMITE_FOTO_ASSINATURA) return "A foto precisa ter até 3 MB.";
  return null;
}
