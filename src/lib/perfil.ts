/** Regras do perfil: CPF, WhatsApp e foto. As mesmas conferências existem no banco. */

export const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** CPF com os dois dígitos verificadores corretos (e que não seja 11111111111 etc.). */
export function cpfValido(valor: unknown): boolean {
  const c = soDigitos(valor);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(c[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(c[9]) && digito(10) === Number(c[10]);
}

/** "52998224725" → "529.982.247-25" (aceita digitação incompleta). */
export function formatarCpf(valor: unknown): string {
  const d = soDigitos(valor).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
}

/** WhatsApp: só dígitos, com DDD e DDI opcional (10 a 13 dígitos). */
export function telefoneValido(valor: unknown): boolean {
  return /^\d{10,13}$/.test(soDigitos(valor));
}

/** "62999998888" → "(62) 99999-8888"; com DDI 55 → "+55 (62) 99999-8888". */
export function formatarTelefone(valor: unknown): string {
  let d = soDigitos(valor).slice(0, 13);
  let ddi = "";
  if (d.length > 11 && d.startsWith("55")) {
    ddi = "+55 ";
    d = d.slice(2);
  }
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (!ddd) return ddi.trim();
  if (!resto) return `${ddi}(${ddd}`;
  const corte = resto.length > 8 ? 5 : 4;
  const base =
    resto.length > corte
      ? `${resto.slice(0, corte)}-${resto.slice(corte)}`
      : resto;
  return `${ddi}(${ddd}) ${base}`;
}

export const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
export const TAMANHO_MAXIMO_FOTO = 5 * 1024 * 1024;
