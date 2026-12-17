import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";
import { texturasDaAssinatura } from "@/lib/assinatura-arte";
import { arquivosDoKitParaAssinatura, identidadeDaAssinatura } from "@/lib/assinatura-kit";
import { LIMITE_PNG } from "@/lib/kit-marca";

function indisponivel(status = 404) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, { params }: RouteContext<"/api/assinatura-logo/[assinatura]">) {
  const { assinatura } = await params;
  const tipo = new URL(request.url).searchParams.get("tipo") ?? "logo";
  const textura = tipo === "contorno" || tipo === "padrao" ? tipo : null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!z.uuid().safeParse(assinatura).success || !url || !chave || (tipo !== "logo" && tipo !== "icone" && !textura)) return indisponivel();

  const banco = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, {
        ...init, signal: init?.signal ?? AbortSignal.timeout(5000),
      }),
    },
  });
  const { data, error } = await banco.from("assinaturas_email")
    .select("agencia_id, cliente_id, clientes!inner(status, excluido_em), agencias!inner(status)")
    .eq("id", assinatura)
    .eq("habilitada", true)
    .is("excluido_em", null)
    .eq("clientes.status", "ativo")
    .is("clientes.excluido_em", null)
    .eq("agencias.status", "ativa")
    .abortSignal(AbortSignal.timeout(5000))
    .maybeSingle();
  if (error) return indisponivel(503);
  if (!data) return indisponivel();

  const identidade = textura ? await identidadeDaAssinatura(banco, data.agencia_id, data.cliente_id) : null;
  const itens = identidade ?? await arquivosDoKitParaAssinatura(banco, data.agencia_id, data.cliente_id);
  const item = tipo === "logo" ? itens.logo : itens.icone;
  if (!item) return indisponivel();
  const { data: arquivo } = await banco.storage.from("arquivos").download(item.caminho);
  if (!arquivo || arquivo.size > LIMITE_PNG) return indisponivel();

  try {
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpeg = bytes[0] === 255 && bytes[1] === 216;
    const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    if (!png && !jpeg && !webp) return indisponivel();
    const imagem = textura && identidade ? (await texturasDaAssinatura(bytes, identidade.cor))[textura] : await sharp(bytes, { limitInputPixels: 16_000_000 })
      .resize(tipo === "icone" ? 96 : 440, tipo === "icone" ? 96 : 176, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(imagem), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return indisponivel();
  }
}
