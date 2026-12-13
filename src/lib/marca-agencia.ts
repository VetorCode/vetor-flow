import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Ordem de preferência do logo para fundo claro (barra e cabeçalhos do portal). */
const ORDEM = ["horizontal", "principal", "positivo", "vertical"];
const TIPOS = ["image/png", "image/jpeg", "image/webp"];

/**
 * Link (1 hora) do logo da agência, do kit de marca dela, para o portal do cliente e para a página de
 * aprovação por link usarem a marca da agência (marca branca). O cliente não lê o kit da agência
 * pelo RLS; o servidor lê só este logo, da agência que a sessão (ou o link validado) já indicou.
 * Sem logo, ou sem a chave de serviço no ambiente, devolve null e a tela mostra o nome da agência.
 */
export async function logoDaAgencia(agenciaId: string): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave || !/^[0-9a-f-]{36}$/i.test(agenciaId)) return null;
  const banco = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await banco
    .from("marca_arquivos")
    .select("slot, caminho, tipo_mime")
    .eq("agencia_id", agenciaId)
    .is("cliente_id", null)
    .is("excluido_em", null)
    .in("slot", ORDEM)
    .not("caminho", "is", null);
  const achado = ORDEM.map((slot) =>
    (data ?? []).find(
      (l) => l.slot === slot && TIPOS.includes(String(l.tipo_mime ?? "")),
    ),
  ).find(Boolean);
  if (!achado?.caminho) return null;
  const { data: assinado } = await banco.storage
    .from("arquivos")
    .createSignedUrl(achado.caminho as string, 3600);
  return assinado?.signedUrl ?? null;
}
