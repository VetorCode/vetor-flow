import { z } from "zod";
import { escaparHtml } from "@/lib/avisos-email-corpo";
import { REDES } from "@/lib/clientes";

const dominio = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;
const emailDaAssinatura = z.email("A conta precisa ter um e-mail válido.");
const telefoneDaAssinatura = /^(?:\+?[\d ().-]+)$/;

function urlHttps(valor: string) {
  if (!valor.startsWith("https://") || /\s/.test(valor)) return null;
  try {
    const url = new URL(valor);
    return !url.username && !url.password && !url.port && dominio.test(url.hostname)
      ? url
      : null;
  } catch {
    return null;
  }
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
  localizacao: z.string().trim().max(120, "A localização pode ter até 120 caracteres."),
  rodape: z.string().trim().max(500, "O rodapé pode ter até 500 caracteres."),
}).transform((dados, ctx) => {
  const site = urlHttps(dados.site);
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
  cargo: z.string().trim().max(100, "O cargo pode ter até 100 caracteres."),
  departamento: z.string().trim().max(100, "O departamento pode ter até 100 caracteres."),
  foto_url: z.string().trim().max(500).optional(),
  telefone: z.string().trim().max(40).refine(
    (valor) => !valor || Boolean(destinoDoTelefone(valor)),
    "Informe um telefone com 8 a 15 dígitos ou deixe o campo em branco.",
  ),
});

export type DadosInstitucionais = z.output<typeof camposInstitucionais>;
export type DadosProfissionais = z.output<typeof dadosProfissionais>;

export const NOME_EXEMPLO = "Seu nome";

export function fotoPublicaDaAssinatura(valor: string, site: string) {
  const texto = valor.trim();
  if (texto.length > 500 || /[?#]/.test(texto)) return null;
  const url = urlHttps(texto);
  if (url?.hostname === "lh3.googleusercontent.com" && /^\/a-?\/[\w=-]+$/.test(url.pathname)) {
    return url;
  }
  return logoInstitucional(texto, urlHttps(site));
}

const social = {
  instagram: { marca: "◎", hosts: ["instagram.com"] },
  linkedin: { marca: "in", hosts: ["linkedin.com"] },
  youtube: { marca: "▶", hosts: ["youtube.com", "youtu.be"] },
  tiktok: { marca: "♪", hosts: ["tiktok.com"] },
  facebook: { marca: "f", hosts: ["facebook.com", "fb.com"] },
};
const tabela = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const linha = "margin:0;color:#475569;font-family:Arial,sans-serif;font-size:13px;line-height:19px;overflow-wrap:anywhere;word-break:break-word";
const divisoria = "1px solid #cbd5e1";
const estiloLink = "color:#334155;text-decoration:underline";

function link(rotulo: string, destino: string) {
  return `<a href="${escaparHtml(destino)}" style="${estiloLink}">${escaparHtml(rotulo)}</a>`;
}

export function renderizarAssinatura(
  empresa: string,
  marca: DadosInstitucionais,
  pessoa: DadosProfissionais,
  redes: Record<string, unknown> = {},
) {
  const site = urlHttps(marca.site);
  const logo = logoInstitucional(marca.logo_url, site);
  const foto = fotoPublicaDaAssinatura(pessoa.foto_url ?? "", marca.site);
  const nome = pessoa.nome.trim() || NOME_EXEMPLO;
  const email = emailDaAssinatura.safeParse(pessoa.email).data ?? "";
  const telefone = destinoDoTelefone(pessoa.telefone.trim());
  const identidade = [pessoa.cargo.trim(), pessoa.departamento.trim(), empresa].filter(Boolean);
  const contatos = [
    { icone: "✉", rotulo: email, destino: email && "mailto:" + encodeURIComponent(email).replace("%40", "@") },
    { icone: "☎", rotulo: telefone ? pessoa.telefone.trim() : "", destino: telefone && "tel:" + telefone },
    { icone: "⌖", rotulo: marca.localizacao.trim(), destino: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(marca.localizacao.trim()) },
    { icone: "↗", rotulo: site?.hostname.replace(/^www\./, "") ?? "", destino: site?.href ?? "" },
  ].filter(({ rotulo }) => rotulo);
  const redesValidas = REDES.flatMap(([chave, rotulo]) => {
    const valor = redes[chave];
    const url = typeof valor === "string" && valor.length <= 500 ? urlHttps(valor.trim()) : null;
    const { marca, hosts } = social[chave];
    return url && hosts.some((host) => url.hostname === host || url.hostname.endsWith("." + host))
      ? [{ rotulo, marca, destino: url.href }]
      : [];
  });

  const avatar = foto
    ? `<img src="${escaparHtml(foto.href)}" alt="${escaparHtml(nome)}" width="88" height="88" style="display:block;width:88px;max-width:100%;height:auto;aspect-ratio:1;border-radius:50%;object-fit:cover;border:0" referrerpolicy="no-referrer">`
    : `<div role="img" aria-label="Sem foto" style="box-sizing:border-box;width:84px;max-width:100%;aspect-ratio:1;border:1px solid #cbd5e1;border-radius:50%;background:#f8fafc;color:#64748b;text-align:center;font:22px/1 Arial,sans-serif"><span aria-hidden="true" style="display:block;padding-top:25%">&#128100;&#65038;</span></div>`;
  const linhasContato = contatos.map(({ icone, rotulo, destino }) =>
    `<p style="${linha};margin-bottom:4px"><span aria-hidden="true" style="display:inline-block;width:18px;color:#0f766e;font-weight:bold">${icone}</span>${link(rotulo, destino)}</p>`,
  ).join("");
  const marcaVisual = logo
    ? `<img src="${escaparHtml(logo.href)}" alt="${escaparHtml("Logo de " + empresa)}" width="135" style="display:block;width:135px;max-width:100%;height:auto;border:0" referrerpolicy="no-referrer">`
    : `<strong style="${linha};font-size:16px;color:#0f172a">${escaparHtml(empresa)}</strong>`;
  const botoesSociais = redesValidas.map(({ rotulo, marca, destino }) =>
    `<a href="${escaparHtml(destino)}" aria-label="${rotulo}" title="${rotulo}" style="display:inline-block;width:24px;line-height:24px;text-align:center;border-radius:50%;margin:0 0 3px 4px;background:#475569;color:#fff;text-decoration:none;font:700 12px/24px Arial,sans-serif">${marca}</a>`,
  ).join("");
  const rodape = marca.rodape.trim();
  return {
    html: `<table ${tabela} width="100%" style="width:100%;max-width:510px;table-layout:fixed"><tbody>
<tr>
<td width="21%" valign="top" style="padding:2px 9px 0 0">${avatar}</td>
<td width="32%" valign="top" style="padding:0 10px 0 0"><p style="${linha};font-size:15px;color:#0f172a"><strong>${escaparHtml(nome)}</strong></p>${identidade.map((valor) => `<p style="${linha}">${escaparHtml(valor)}</p>`).join("")}</td>
${contatos.length ? `<td width="47%" valign="top" style="border-left:${divisoria};padding:0 0 0 10px">${linhasContato}</td>` : '<td width="47%"></td>'}
</tr>
<tr><td colspan="3" style="padding-top:16px"><table ${tabela} width="100%" style="border-top:${divisoria};table-layout:fixed"><tbody><tr><td width="46%" valign="middle" style="padding-top:13px">${marcaVisual}</td><td width="54%" align="right" valign="middle" style="padding-top:13px">${botoesSociais}</td></tr></tbody></table></td></tr>
${rodape ? `<tr><td colspan="3" style="padding-top:15px"><p style="${linha};font-size:11px;line-height:16px">${escaparHtml(rodape).replace(/\r?\n/g, "<br>")}</p></td></tr>` : ""}
</tbody></table>`,
    texto: [
      nome, ...identidade, email, telefone && pessoa.telefone.trim(), marca.localizacao.trim(),
      site?.href, ...redesValidas.map(({ rotulo, destino }) => rotulo + ": " + destino), rodape,
    ].filter(Boolean).join("\n"),
  };
}
