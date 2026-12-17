import { z } from "zod";
import {
  BUCKET_FOTOS_ASSINATURA, caminhoFotoDaAssinatura, LIMITE_PNG_FOTO,
  prepararFotoDaAssinatura, referenciaDaFotoValida,
} from "@/lib/assinatura-foto";
import { criarClienteServico } from "@/lib/supabase/servico";

const parametros = z.object({ assinatura: z.uuid(), pessoa: z.uuid(), codigo: z.string() });
const indisponivel = (status = 404) => new Response(null, {
  status, headers: { "Cache-Control": "no-store" },
});

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/assinatura-foto/[assinatura]/[pessoa]/[codigo]">,
) {
  const valida = parametros.safeParse(await params);
  const segredo = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!valida.success || !segredo || !referenciaDaFotoValida(valida.data, valida.data.codigo, segredo)) {
    return indisponivel();
  }

  const banco = criarClienteServico();
  if (!banco) return indisponivel();
  const foto = valida.data;
  const { data: config, error } = await banco.from("assinaturas_email")
    .select("agencia_id, cliente_id, clientes!inner(status, excluido_em), agencias!inner(status)")
    .eq("id", foto.assinatura).eq("habilitada", true).is("excluido_em", null)
    .eq("clientes.status", "ativo").is("clientes.excluido_em", null).eq("agencias.status", "ativa")
    .abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if (error) return indisponivel(503);
  if (!config) return indisponivel();

  const [acesso, membro] = await Promise.all([
    banco.from("acessos_cliente").select("id").eq("agencia_id", config.agencia_id)
      .eq("cliente_id", config.cliente_id).eq("pessoa_id", foto.pessoa).is("excluido_em", null)
      .abortSignal(AbortSignal.timeout(5000)).maybeSingle(),
    banco.from("membros").select("id").eq("agencia_id", config.agencia_id)
      .eq("pessoa_id", foto.pessoa).eq("ativo", true).is("excluido_em", null)
      .abortSignal(AbortSignal.timeout(5000)).maybeSingle(),
  ]);
  if (acesso.error || membro.error) return indisponivel(503);
  if (!acesso.data || !membro.data) return indisponivel();

  const { data: png } = await banco.storage.from(BUCKET_FOTOS_ASSINATURA)
    .download(caminhoFotoDaAssinatura(foto), {}, { signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!png || png.size > LIMITE_PNG_FOTO) return indisponivel();

  try {
    const imagem = await prepararFotoDaAssinatura(Buffer.from(await png.arrayBuffer()), true);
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
