import { createClient } from "@supabase/supabase-js";
import type { BlocoProposta } from "@/lib/propostas";
import { lerPropostaPublica } from "@/lib/proposta-publica";

const TIPOS: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};
const LIMITE = 12 * 1024 * 1024;

function indisponivel(status = 404) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Imagem de um bloco da proposta, para quem tem o link. Só serve o que está na própria proposta. */
export async function GET(
  _: Request,
  { params }: RouteContext<"/api/proposta-imagem/[slug]/[bloco]/[n]">,
) {
  const { slug, bloco, n } = await params;
  const b = Number(bloco);
  const k = Number(n);
  if (!Number.isInteger(b) || !Number.isInteger(k) || b < 0 || k < 0)
    return indisponivel();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return indisponivel(503);

  const proposta = await lerPropostaPublica(slug);
  const imagem = (proposta?.blocos as BlocoProposta[] | undefined)?.[b]
    ?.imagens?.[k];
  if (!proposta || !imagem) return indisponivel();
  const caminho = imagem.caminho;
  const ext = caminho.split(".").pop()?.toLowerCase() ?? "";
  if (
    !caminho.startsWith(`${proposta.agencia_id}/propostas/`) ||
    caminho.includes("..") ||
    !TIPOS[ext]
  )
    return indisponivel();

  const banco = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: arquivo } = await banco.storage
    .from("arquivos")
    .download(caminho);
  if (!arquivo || arquivo.size > LIMITE) return indisponivel();
  return new Response(await arquivo.arrayBuffer(), {
    headers: {
      "Content-Type": TIPOS[ext],
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
    },
  });
}
