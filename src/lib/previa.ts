import { tipoDeArquivo } from "@/lib/arquivos";
import type { MidiaDaPrevia } from "@/components/previa-como-postado";

/** Artes de uma versão, na ordem em que o cliente as vê (arquivo principal e depois os extras). */
export function midiasDaVersao(
  versao: {
    id: string;
    caminho: string;
    nome: string;
    tipo_mime: string | null;
  },
  extras: {
    versao_id: string;
    ordem: number;
    caminho: string;
    nome: string;
    tipo_mime: string | null;
  }[],
  urls: Map<string, string>,
): MidiaDaPrevia[] {
  const lista = [
    versao,
    ...extras
      .filter((e) => e.versao_id === versao.id)
      .sort((a, b) => a.ordem - b.ordem),
  ];
  const midias: MidiaDaPrevia[] = [];
  for (const m of lista) {
    const tipo = tipoDeArquivo(m.tipo_mime, m.nome);
    const url = urls.get(m.caminho);
    if (url && (tipo === "imagem" || tipo === "video")) {
      midias.push({ url, tipo });
    }
  }
  return midias;
}
