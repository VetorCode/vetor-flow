/**
 * Variáveis públicas do Supabase. Os valores vêm do ambiente (.env.local no
 * computador, Environment Variables na Vercel). Nada de chave no código.
 *
 * A chave publicável (ou a antiga "anon") é feita para ficar no navegador:
 * quem protege os dados é o RLS do banco.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) {
    throw new Error(
      "Faltam NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copie .env.example para .env.local e preencha.",
    );
  }
  return { url, chave };
}
