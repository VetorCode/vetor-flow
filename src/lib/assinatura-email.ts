import { z } from "zod";
import { corLegivel, corSobre, fundoDaAssinatura, layoutDaAssinatura, usaTextura, type LayoutAssinatura } from "@/lib/assinatura-modelo";
import { escaparHtml } from "@/lib/avisos-email-corpo";
import { normalizarHex } from "@/lib/relatorio/cores";

const dominio = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;
const emailDaAssinatura = z.string().trim().max(254).pipe(z.email("Informe um e-mail válido."));
const telefoneDaAssinatura = /^(?:\+?[\d ().-]+)$/;

function urlHttps(valor: string) {
  if (!valor.startsWith("https://") || /[\s\\]/.test(valor)) return null;
  try {
    const url = new URL(valor);
    return !url.username && !url.password && !url.port && dominio.test(url.hostname)
      ? url
      : null;
  } catch {
    return null;
  }
}

function urlInstitucional(valor: string) {
  const texto = valor.trim();
  if (!texto || texto.startsWith("/") || texto.length > 500) return null;
  const url = urlHttps(/^[a-z][a-z0-9+.-]*:/i.test(texto) ? texto : `https://${texto}`);
  return url && url.href.length <= 500 ? url : null;
}

function logoInstitucional(valor: string, site: URL | null) {
  const url = urlHttps(valor);
  const raiz = site?.hostname.replace(/^www\./, "");
  if (!url || !raiz || /[?#]/.test(valor)) return null;
  if (url.hostname !== raiz && !url.hostname.endsWith("." + raiz)) return null;
  if (/\/storage\/v1\//i.test(url.pathname) || !/\.(png|jpe?g)$/i.test(url.pathname)) return null;
  return url.href.length <= 500 ? url : null;
}

export const camposInstitucionais = z.object({
  site: z.string().trim().max(500, "O site pode ter até 500 caracteres."),
  logo_url: z.string().trim().max(500, "O endereço do logo pode ter até 500 caracteres."),
  rodape: z.string().trim().max(500, "O rodapé pode ter até 500 caracteres."),
}).transform((dados, ctx) => {
  const site = urlInstitucional(dados.site);
  const logo = logoInstitucional(dados.logo_url, site);
  if (dados.site && (!site || site.href.length > 500)) {
    ctx.addIssue({ code: "custom", path: ["site"], message: "Informe o endereço HTTPS do site institucional." });
  }
  if (dados.logo_url && !logo) {
    ctx.addIssue({
      code: "custom",
      path: ["logo_url"],
      message: "Use um PNG ou JPEG público do domínio do site da empresa, com um endereço HTTPS permanente.",
    });
  }
  return { ...dados, site: site?.href ?? "", logo_url: logo?.href ?? "" };
});

function destinoDoTelefone(valor: string) {
  const numero = valor.replace(/\D/g, "");
  if (!telefoneDaAssinatura.test(valor) || numero.length < 8 || numero.length > 15) return "";
  return (valor.startsWith("+") ? "+" : "") + numero;
}

export const dadosProfissionais = z.object({
  nome: z.string().trim().min(1, "Informe seu nome profissional.").max(120, "O nome pode ter até 120 caracteres."),
  email: emailDaAssinatura,
  cargo: z.string().trim().max(100, "A função pode ter até 100 caracteres."),
  departamento: z.string().trim().max(100, "O departamento pode ter até 100 caracteres."),
  foto_url: z.string().trim().max(500).optional(),
  telefone: z.string().trim().max(40).refine(
    (valor) => !valor || Boolean(destinoDoTelefone(valor)),
    "Informe um telefone com 8 a 15 dígitos ou deixe o campo em branco.",
  ),
});

export type DadosInstitucionais = z.output<typeof camposInstitucionais> & { localizacao: string };
export type DadosProfissionais = z.output<typeof dadosProfissionais>;
export type MarcaDaAssinatura = {
  logo?: string | null;
  icone?: string | null;
  cor?: string;
  layout?: LayoutAssinatura;
  /** Largura dividida pela altura do logo, para caber na caixa sem distorcer. */
  proporcaoDoLogo?: number | null;
  origemDosIcones?: string;
  /** Pasta pública com os ícones já pintados; sem ela, vale a rota que pinta na hora. */
  pastaDosIcones?: string;
  foto?: string | null;
  fundoModelo?: string | null;
  textura?: { url: string; repetida: boolean } | null;
};

export const NOME_EXEMPLO = "Seu nome";

export function fotoPublicaDaAssinatura(valor: string, site: string) {
  const texto = valor.trim();
  if (texto.length > 500 || /[?#]/.test(texto)) return null;
  const url = urlHttps(texto);
  if (url?.hostname === "lh3.googleusercontent.com" && /^\/a-?\/[\w=-]+$/.test(url.pathname)) {
    return url;
  }
  return logoInstitucional(texto, urlInstitucional(site));
}

const redesDaAssinatura = [
  { chave: "instagram", rotulo: "Instagram", hosts: ["instagram.com"], perfil: "https://www.instagram.com/" },
  { chave: "linkedin", rotulo: "LinkedIn", hosts: ["linkedin.com"], perfil: "https://www.linkedin.com/company/" },
  { chave: "youtube", rotulo: "YouTube", hosts: ["youtube.com", "youtu.be"], perfil: "https://www.youtube.com/@" },
  { chave: "tiktok", rotulo: "TikTok", hosts: ["tiktok.com"], perfil: "https://www.tiktok.com/@" },
  { chave: "facebook", rotulo: "Facebook", hosts: ["facebook.com", "fb.com"], perfil: "https://www.facebook.com/" },
] as const;

const textoDeProtecao = "Esta mensagem é confidencial e de uso exclusivo do destinatário. Para compartilhá-la, obtenha autorização por escrito do remetente. Se você a recebeu por engano, avise o remetente respondendo a este e-mail e exclua a mensagem.";
const tabela = 'cellpadding="0" cellspacing="0" border="0"';
const LARGURA = 560;
const tinta = "#111827";
const apoio = "#4b5563";
const discreto = "#666666";
const fio = "#e2e5ea";
// Herdada por todo o texto: escrita uma vez só, porque o Gmail limita o tamanho da assinatura.
const quebra = "overflow-wrap:anywhere;word-break:break-word";
export const LIMITE_DO_GMAIL = 10_000;

function estiloTexto(tamanho: number, altura: number, cor: string, extra = "") {
  return `color:${cor};font-family:Arial,sans-serif;font-size:${tamanho}px;line-height:${altura}px;${extra}`;
}

// Alguns programas descartam padding, margin e border ao importar a assinatura. Por isso espaços e
// linhas são células com medida em atributo, e cada texto é uma linha de tabela, sem <p>.
function linhaDeTexto(conteudo: string, estilo: string) {
  return conteudo ? `<tr><td style="${estilo}">${conteudo}</td></tr>` : "";
}

function respiro(altura: number, colunas = 1) {
  return `<tr><td${colunas > 1 ? ` colspan="${colunas}"` : ""} height="${altura}" style="font-size:0;line-height:${altura}px">&nbsp;</td></tr>`;
}

function vao(largura: number) {
  return `<td width="${largura}" style="min-width:${largura}px;font-size:0">&nbsp;</td>`;
}

function traco(cor: string) {
  return `<tr><td height="1" bgcolor="${cor}" style="font-size:0;line-height:1px">&nbsp;</td></tr>`;
}

function bloco(linhas: string, atributos = "") {
  return `<table ${tabela}${atributos}><tbody>${linhas}</tbody></table>`;
}

/** Margem interna feita de células, para o conteúdo não encostar na borda nem sem padding. */
function moldura(conteudo: string, lados: number, cima: number, baixo: number) {
  return bloco(`${cima ? respiro(cima, lados ? 3 : 1) : ""}<tr>${lados ? vao(lados) : ""}<td valign="top">${conteudo}</td>${lados ? vao(lados) : ""}</tr>${baixo ? respiro(baixo, lados ? 3 : 1) : ""}`, ' width="100%"');
}

function link(conteudo: string, destino: string, cor: string) {
  return `<a href="${escaparHtml(destino)}" style="color:${cor};text-decoration:none">${conteudo}</a>`;
}

/** Quebra de linha no meio do código atrapalha quem importa a assinatura; as dos textos já viraram <br>. */
function emUmaLinha(html: string) {
  return html.replace(/\s*[\r\n\u2028\u2029]+\s*/g, " ");
}

function iniciais(nome: string) {
  const partes = nome.split(/\s+/).map((parte) => parte.match(/[\p{L}\p{N}]/u)?.[0] ?? "").filter(Boolean);
  return [partes[0], partes.length > 1 ? partes.at(-1) : ""].join("").toUpperCase();
}

/** Encaixa o logo numa caixa máxima; sem a proporção, vale a largura. */
function medidasDoLogo(proporcao: number | null | undefined, largura: number, altura: number) {
  if (!proporcao || !Number.isFinite(proporcao) || proporcao <= 0) return { largura, altura: null };
  const final = Math.max(1, Math.round(Math.min(largura, altura * proporcao)));
  return { largura: final, altura: Math.max(1, Math.round(final / proporcao)) };
}

// HTML para e-mail: uma linha contínua, só com tabelas, textos, links e imagens. Comentários
// condicionais e <div> quebram ferramentas que importam a assinatura.
export function renderizarAssinatura(
  empresa: string,
  marca: DadosInstitucionais,
  pessoa: DadosProfissionais,
  redes: Record<string, unknown> = {},
  kit: MarcaDaAssinatura = {},
) {
  const layout = layoutDaAssinatura(kit.layout);
  const site = urlInstitucional(marca.site);
  const logo = kit.logo || logoInstitucional(marca.logo_url, site)?.href;
  const fundo = fundoDaAssinatura(kit.fundoModelo);
  const cor = normalizarHex(kit.cor) ?? "#374151";
  const corTexto = corLegivel(cor, fundo);
  const foto = kit.foto || fotoPublicaDaAssinatura(pessoa.foto_url ?? "", marca.site)?.href;
  const nome = pessoa.nome.trim() || NOME_EXEMPLO;
  const email = emailDaAssinatura.safeParse(pessoa.email).data ?? "";
  const telefone = destinoDoTelefone(pessoa.telefone.trim());
  const localizacao = marca.localizacao.trim();
  const papel = [pessoa.cargo.trim(), pessoa.departamento.trim()].filter(Boolean);
  const contatos = [
    { icone: "phone", rotulo: telefone ? pessoa.telefone.trim() : "", destino: telefone && "tel:" + telefone },
    { icone: "mail", rotulo: email, destino: email && "mailto:" + encodeURIComponent(email).replace("%40", "@") },
    { icone: "url", rotulo: site?.hostname.replace(/^www\./, "") ?? "", destino: site?.href ?? "" },
    { icone: "map", rotulo: localizacao, destino: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(localizacao.replace(/\s*\r?\n\s*/g, ", ")) },
  ].filter(({ rotulo }) => rotulo);
  const perfis = redesDaAssinatura.flatMap(({ chave, rotulo, hosts, perfil }) => {
    const valor = redes[chave];
    const texto = typeof valor === "string" ? valor.trim() : "";
    const url = urlInstitucional(/^@[a-z0-9][a-z0-9._-]{0,99}$/i.test(texto)
      ? perfil + texto.slice(1)
      : texto);
    return url && hosts.some((host) => url.hostname === host || url.hostname.endsWith("." + host))
      ? [{ chave, rotulo, destino: url.href }]
      : [];
  });

  const corDosIcones = corTexto.slice(1);
  const enderecoDoIcone = (arquivo: string) => escaparHtml(kit.pastaDosIcones
    ? `${kit.pastaDosIcones}/${arquivo}.png`
    : `${kit.origemDosIcones ?? ""}/api/assinatura-icone/${arquivo}.png?cor=${corDosIcones}`);
  const icone = (arquivo: string, lado: number, alt: string) =>
    `<img src="${enderecoDoIcone(arquivo)}" alt="${alt}" width="${lado}" height="${lado}" style="display:block;border:0">`;

  const monograma = layout === "faixa"
    ? { texto: iniciais(nome), fundo: corSobre(cor), cor: corSobre(cor) === cor ? tinta : corLegivel(cor, corSobre(cor)) }
    : { texto: iniciais(nome), fundo: cor, cor: corSobre(cor) };
  const avatar = (lado: number) => foto
    ? `<img src="${escaparHtml(foto)}" alt="${escaparHtml(nome)}" width="${lado}" height="${lado}" style="display:block;width:${lado}px;height:${lado}px;max-width:none;border:0;border-radius:50%;object-fit:cover" referrerpolicy="no-referrer">`
    : `<table ${tabela} aria-hidden="true" style="border-collapse:separate"><tbody><tr><td align="center" valign="middle" width="${lado}" height="${lado}" bgcolor="${monograma.fundo}" style="width:${lado}px;min-width:${lado}px;height:${lado}px;border-radius:50%;${estiloTexto(Math.round(lado * 0.34), Math.round(lado * 0.4), monograma.cor, "font-weight:700;letter-spacing:1px;text-align:center")}">${escaparHtml(monograma.texto)}</td></tr></tbody></table>`;

  const logoVisual = (larguraMaxima: number, alturaMaxima: number) => {
    const { largura, altura } = medidasDoLogo(kit.proporcaoDoLogo, larguraMaxima, alturaMaxima);
    const visual = logo
      ? `<img src="${escaparHtml(logo)}" alt="${escaparHtml("Logo de " + empresa)}" width="${largura}"${altura ? ` height="${altura}"` : ""} style="display:block;width:${largura}px;height:${altura ? altura + "px" : "auto"};max-width:none;border:0">`
      : `<strong style="${estiloTexto(16, 20, corTexto, "font-weight:700")}">${escaparHtml(empresa)}</strong>`;
    return site ? link(visual, site.href, corTexto) : visual;
  };

  const redesVisuais = (lado: number) => perfis.length
    ? bloco(`<tr>${perfis.map(({ chave, rotulo, destino }) =>
      `<td valign="middle">${link(icone(chave, lado, rotulo), destino, corTexto)}</td>`).join(vao(6))}</tr>`)
    : "";

  const textoDoContato = ({ rotulo, destino }: (typeof contatos)[number]) =>
    link(escaparHtml(rotulo).replace(/\r?\n/g, "<br>"), destino, apoio);
  const listaDeContatos = (itens: typeof contatos) => itens.length
    ? bloco(itens.map((item) =>
      `<tr><td valign="${item.rotulo.includes("\n") ? "top" : "middle"}" width="14">${icone(item.icone, 14, "")}</td>${vao(8)}<td style="${estiloTexto(13, 18, apoio)}">${textoDoContato(item)}</td></tr>`).join(respiro(6, 3)))
    : "";

  const textura = kit.textura && usaTextura(layout) ? escaparHtml(kit.textura.url) : "";
  const areaDaMarca = (estilo: string) => textura
    ? ` background="${textura}" style="${[estilo, `background-image:url(&quot;${textura}&quot;)`, "background-position:center", `background-repeat:${kit.textura?.repetida ? "repeat" : "no-repeat"}`].filter(Boolean).join(";")}"`
    : estilo ? ` style="${estilo}"` : "";
  const linhaDaMarca = bloco(`<tr><td valign="middle">${logoVisual(150, 48)}</td>${vao(16)}<td align="right" valign="middle">${redesVisuais(24)}</td></tr>`, ' width="100%"');

  const nomeVisual = (tamanho: number, corDoNome = tinta) =>
    linhaDeTexto(escaparHtml(nome), estiloTexto(tamanho, Math.round(tamanho * 1.25), corDoNome, "font-weight:700"));
  const papelVisual = (corDoPapel = corTexto) =>
    linhaDeTexto(papel.map(escaparHtml).join(" &middot; "), estiloTexto(13, 20, corDoPapel, "font-weight:700"));
  const empresaVisual = (corDaEmpresa = discreto) =>
    linhaDeTexto(escaparHtml(empresa), estiloTexto(13, 19, corDaEmpresa));

  const abrir = (estilo: string) =>
    `<table ${tabela} width="${LARGURA}" bgcolor="${fundo}" style="width:100%;max-width:${LARGURA}px;border-collapse:separate;border-spacing:0;background-color:${fundo};${quebra}${estilo && ";" + estilo}"><tbody>`;
  const fechar = "</tbody></table>";
  // Sobre branco a assinatura encosta na margem do e-mail; com cor, o conteúdo precisa de respiro.
  const margem = fundo === "#ffffff" ? 0 : 20;
  const contatosAbaixo = (altura: number) => contatos.length
    ? `${respiro(altura)}<tr><td>${listaDeContatos(contatos)}</td></tr>` : "";

  const desenhos: Record<LayoutAssinatura, () => string> = {
    editorial: () => `${abrir(margem ? "border-radius:12px" : "")}<tr><td>${moldura(
      bloco(`<tr><td valign="top" width="88">${avatar(88)}</td>${vao(18)}<td width="2" bgcolor="${cor}" style="min-width:2px;font-size:0">&nbsp;</td>${vao(18)}<td valign="top">${bloco(`${nomeVisual(21)}${papelVisual()}${empresaVisual()}${contatosAbaixo(10)}`)}</td></tr>`),
      margem, margem, 18,
    )}</td></tr>${traco(fio)}<tr><td${areaDaMarca("")}>${moldura(linhaDaMarca, margem, 14, margem || 4)}</td></tr>${fechar}`,

    cartao: () => {
      const marcaDoCartao = bloco(`<tr><td align="center">${avatar(76)}</td></tr>${respiro(14)}<tr><td align="center">${logoVisual(120, 56)}</td></tr>${perfis.length ? `${respiro(14)}<tr><td align="center">${redesVisuais(20)}</td></tr>` : ""}`);
      const pessoaDoCartao = bloco(`${nomeVisual(19)}${papelVisual()}${empresaVisual()}${contatosAbaixo(12)}`);
      return `${abrir(`border:1px solid ${fio};border-radius:12px`)}<tr><td height="4" bgcolor="${cor}" style="height:4px;border-radius:11px 11px 0 0;font-size:0;line-height:4px">&nbsp;</td></tr><tr><td>${moldura(
        bloco(`<tr><td align="center" valign="middle" width="124">${marcaDoCartao}</td>${vao(20)}<td width="1" bgcolor="${fio}" style="min-width:1px;font-size:0">&nbsp;</td>${vao(20)}<td valign="middle">${pessoaDoCartao}</td></tr>`), 18, 18, 18,
      )}</td></tr>${fechar}`;
    },

    faixa: () => {
      const sobre = corSobre(cor);
      return `${abrir(`border:1px solid ${fio};border-radius:12px`)}<tr><td bgcolor="${cor}" style="border-radius:11px 11px 0 0">${moldura(
        bloco(`<tr><td valign="middle" width="76">${avatar(76)}</td>${vao(18)}<td valign="middle">${bloco(`${nomeVisual(22, sobre)}${papelVisual(sobre)}${empresaVisual(sobre)}`)}</td></tr>`), 22, 18, 18,
      )}</td></tr>${contatos.length ? `<tr><td>${moldura(listaDeContatos(contatos), 22, 14, 14)}</td></tr>` : ""}${traco(fio)}<tr><td${areaDaMarca("border-radius:0 0 11px 11px")}>${moldura(linhaDaMarca, 22, 14, 14)}</td></tr>${fechar}`;
    },

    minimo: () => {
      const emLinha = contatos.filter((item) => item.icone !== "map");
      const endereco = contatos.find((item) => item.icone === "map");
      const simbolo = kit.icone
        ? `<img src="${escaparHtml(kit.icone)}" alt="${escaparHtml("Logo de " + empresa)}" width="44" style="display:block;width:44px;height:auto;max-width:none;border:0">`
        : logoVisual(96, 44);
      return `${abrir(margem ? "border-radius:12px" : "")}<tr><td>${moldura(
        bloco(`<tr><td valign="top">${simbolo}</td>${vao(18)}<td valign="top">${bloco(`${nomeVisual(16)}${linhaDeTexto([...papel, empresa].map(escaparHtml).join(" &middot; "), estiloTexto(13, 20, corTexto))}${respiro(6)}${linhaDeTexto(emLinha.map(textoDoContato).join("&nbsp;&nbsp;&nbsp; "), estiloTexto(13, 20, apoio))}${endereco ? linhaDeTexto(link(escaparHtml(endereco.rotulo.replace(/\s*\r?\n\s*/g, ", ")), endereco.destino, discreto), estiloTexto(12, 18, discreto)) : ""}${perfis.length ? `${respiro(10)}<tr><td>${redesVisuais(20)}</td></tr>` : ""}`)}</td></tr>`), margem, margem, margem,
      )}</td></tr>${fechar}`;
    },
  };

  const rodape = marca.rodape.trim();
  const aviso = rodape && rodape !== textoDeProtecao ? [rodape, textoDeProtecao] : [textoDeProtecao];
  const corpo = emUmaLinha(desenhos[layout]());
  return {
    /** Assinatura sem o aviso legal, para as miniaturas dos modelos. */
    corpo,
    icones: [...(layout === "minimo" ? [] : contatos.map((item) => item.icone)), ...perfis.map(({ chave }) => chave)],
    corDosIcones,
    /** Iniciais no lugar da foto; quem publica as transforma em imagem, que fica redonda em todo lugar. */
    monograma: foto || layout === "minimo" ? null : monograma,
    html: emUmaLinha(`${corpo}<table ${tabela} width="${LARGURA}" style="width:100%;max-width:${LARGURA}px;${quebra}"><tbody>${respiro(14)}${aviso.map((valor) =>
      linhaDeTexto(escaparHtml(valor).replace(/\r?\n/g, "<br>"), estiloTexto(10, 14, discreto))).join(respiro(4))}</tbody></table>`),
    texto: [
      nome, ...papel, empresa, ...contatos.map(({ icone: tipo, rotulo, destino }) => tipo === "url" ? destino : rotulo),
      ...perfis.map(({ rotulo, destino }) => rotulo + ": " + destino), ...aviso,
    ].filter(Boolean).join("\n"),
  };
}
