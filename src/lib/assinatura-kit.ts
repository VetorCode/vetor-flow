import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMITE_PNG, slotDe } from "@/lib/kit-marca";
import { paletaDoCliente } from "@/lib/relatorio/cores";

const ordem = ["principal", "horizontal", "positivo", "vertical", "icone"];
const tipos = ["image/png", "image/jpeg", "image/webp"];

export async function arquivosDoKitParaAssinatura(banco: SupabaseClient, agencia: string, cliente: string) {
  const { data } = await banco.from("marca_arquivos")
    .select("slot, caminho, tipo_mime, tamanho")
    .eq("agencia_id", agencia)
    .eq("cliente_id", cliente)
    .is("excluido_em", null)
    .in("slot", ordem)
    .not("caminho", "is", null)
    .abortSignal(AbortSignal.timeout(5000));
  const pasta = `${agencia}/clientes/${cliente}/`;
  const arquivos = new Map<string, { caminho: string; rotulo: string }>();
  for (const slot of ordem) {
    const arquivo = data?.find((item) => item.slot === slot
      && typeof item.caminho === "string"
      && item.caminho.startsWith(pasta)
      && /^[a-z0-9_.-]+$/i.test(item.caminho.slice(pasta.length))
      && !item.caminho.slice(pasta.length).includes("..")
      && tipos.includes(item.tipo_mime ?? "")
      && (item.tamanho == null || item.tamanho <= LIMITE_PNG));
    if (arquivo) arquivos.set(slot, { caminho: String(arquivo.caminho), rotulo: slotDe(slot)?.rotulo ?? slot });
  }
  const icone = arquivos.get("icone");
  const logo = ordem.filter((slot) => slot !== "icone")
    .map((slot) => arquivos.get(slot)).find(Boolean) ?? icone;
  return { logo, icone: icone?.caminho !== logo?.caminho ? icone : undefined };
}

export async function identidadeDaAssinatura(banco: SupabaseClient, agencia: string, cliente: string) {
  const [arquivos, { data }] = await Promise.all([
    arquivosDoKitParaAssinatura(banco, agencia, cliente),
    banco.from("cliente_marca").select("cores").eq("agencia_id", agencia)
      .eq("cliente_id", cliente).is("excluido_em", null).maybeSingle(),
  ]);
  const cores = Array.isArray(data?.cores)
    ? data.cores.filter((valor): valor is string => typeof valor === "string")
    : [];
  const paleta = paletaDoCliente(cores);
  return { ...arquivos, cor: paleta.forte, cores };
}

/** Arquivo do kit em memória; nulo quando não existe ou passa do limite. */
export async function baixarDoKit(banco: SupabaseClient, caminho?: string) {
  if (!caminho) return null;
  const { data: arquivo } = await banco.storage.from("arquivos").download(caminho, {}, {
    signal: AbortSignal.timeout(5000),
  });
  return arquivo && arquivo.size <= LIMITE_PNG ? Buffer.from(await arquivo.arrayBuffer()) : null;
}
