/** Busca da Central de Ajuda. Sem dependência do conteúdo, para ir leve ao navegador. */

/** Tira acento e caixa para a busca achar "configuracoes" ao digitar "Configurações". */
export function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export type ItemBusca = {
  tipo: "artigo" | "pergunta";
  titulo: string;
  resumo: string;
  href: string;
  texto: string;
  categoria: string;
};

/**
 * Busca simples: cada palavra digitada precisa aparecer em algum lugar do item.
 * Título pesa mais que resumo, e resumo mais que o texto.
 */
export function buscar(termo: string, itens: ItemBusca[]): ItemBusca[] {
  const palavras = normalizar(termo)
    .split(/\s+/)
    .filter((p) => p.length > 1);
  if (!palavras.length) return [];
  const pontuados: { item: ItemBusca; pontos: number }[] = [];
  for (const item of itens) {
    const titulo = normalizar(item.titulo);
    const resumo = normalizar(item.resumo);
    const texto = normalizar(item.texto);
    let pontos = 0;
    let todas = true;
    for (const p of palavras) {
      const naTitulo = titulo.includes(p);
      const noResumo = resumo.includes(p);
      const noTexto = texto.includes(p);
      if (!naTitulo && !noResumo && !noTexto) {
        todas = false;
        break;
      }
      pontos += (naTitulo ? 6 : 0) + (noResumo ? 3 : 0) + (noTexto ? 1 : 0);
    }
    if (todas) pontuados.push({ item, pontos });
  }
  return pontuados.sort((a, b) => b.pontos - a.pontos).map((x) => x.item);
}
