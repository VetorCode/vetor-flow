import { SLOTS, type SlotChave } from "@/lib/kit-marca";
import { criarClienteServidor } from "@/lib/supabase/server";
import { SlotCartao, type ItemView } from "./slot-cartao";

/**
 * O kit de marca de um dono: a agência (clienteId nulo) ou um cliente.
 * Mostra as oito posições do padrão, cada uma com o arquivo atual.
 */
export async function KitDeMarca({
  clienteId,
  podeEditar,
}: {
  clienteId: string | null;
  podeEditar: boolean;
}) {
  const supabase = await criarClienteServidor();
  const busca = supabase
    .from("marca_arquivos")
    .select("id, slot, nome, caminho, link")
    .is("excluido_em", null);
  const { data } = await (clienteId
    ? busca.eq("cliente_id", clienteId)
    : busca.is("cliente_id", null));

  const porSlot = new Map<string, NonNullable<typeof data>[number]>();
  for (const l of data ?? []) porSlot.set(l.slot as string, l);

  // links assinados: prévia das imagens e download dos demais
  const imagens = SLOTS.filter((s) =>
    (s.exts as readonly string[]).includes("png"),
  );
  const caminhosImagem = imagens
    .map((s) => porSlot.get(s.chave)?.caminho as string | null | undefined)
    .filter((c): c is string => !!c);
  const caminhosArquivo = (["vetor", "manual"] as SlotChave[])
    .map((k) => porSlot.get(k)?.caminho as string | null | undefined)
    .filter((c): c is string => !!c);
  const urls = new Map<string, string>();
  const [previas, baixaveis] = await Promise.all([
    caminhosImagem.length
      ? supabase.storage.from("arquivos").createSignedUrls(caminhosImagem, 3600)
      : null,
    caminhosArquivo.length
      ? supabase.storage
          .from("arquivos")
          .createSignedUrls(caminhosArquivo, 3600, { download: true })
      : null,
  ]);
  for (const a of [...(previas?.data ?? []), ...(baixaveis?.data ?? [])])
    if (a.path && a.signedUrl) urls.set(a.path, a.signedUrl);

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {SLOTS.map((slot) => {
        const linha = porSlot.get(slot.chave);
        const item: ItemView | null = linha
          ? {
              id: linha.id as string,
              nome: linha.nome as string,
              url: linha.caminho
                ? (urls.get(linha.caminho as string) ?? null)
                : null,
              link: (linha.link as string | null) ?? null,
              ehImagem: (slot.exts as readonly string[]).includes("png"),
            }
          : null;
        return (
          <SlotCartao
            key={slot.chave}
            clienteId={clienteId}
            slot={{
              chave: slot.chave,
              rotulo: slot.rotulo,
              ajuda: slot.ajuda,
              exts: slot.exts,
              fundo: slot.fundo,
              aceitaLink: "aceitaLink" in slot ? slot.aceitaLink : undefined,
            }}
            item={item}
            podeEditar={podeEditar}
          />
        );
      })}
    </div>
  );
}
