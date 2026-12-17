import { describe, expect, it } from "vitest";
import { camposInstitucionais, dadosProfissionais, renderizarAssinatura } from "./assinatura-email";
import { LAYOUTS_ASSINATURA } from "./assinatura-modelo";
import { contraste } from "./relatorio/cores";

const marca = {
  site: "https://empresa.example",
  logo_url: "https://media.empresa.example/logo.png",
  localizacao: "Goiânia – GO",
  rodape: "Atendimento de segunda a sexta.",
};
const profissional = {
  nome: "João & Ana",
  email: "joao+comercial@empresa.example",
  cargo: "Atendimento",
  departamento: "",
  telefone: "+55 (62) 99999-0000",
};

describe("assinatura de e-mail", () => {
  it("entrega texto e HTML com os mesmos dados, destinos corretos e logo acessível", () => {
    const { html, texto } = renderizarAssinatura("Empresa A", marca, profissional);
    expect(html).toContain("João &amp; Ana");
    expect(html).toContain('href="mailto:joao%2Bcomercial@empresa.example" style="color:#4b5563;text-decoration:none"');
    expect(html).not.toContain("text-decoration:underline");
    expect(html).toContain('href="tel:+5562999990000"');
    expect(html).toContain('href="https://empresa.example/"');
    expect(html).toContain('alt="Logo de Empresa A"');
    expect(texto).toContain("João & Ana");
    expect(texto).toContain("joao+comercial@empresa.example");
    expect(texto).toContain("+55 (62) 99999-0000");
    expect(texto).not.toContain("\n\n");
  });

  it("omite campos vazios e mantém a empresa como texto mesmo sem logo", () => {
    const resultado = renderizarAssinatura("Empresa A", {
      site: "", logo_url: "", localizacao: "", rodape: "",
    }, { ...profissional, telefone: "", cargo: "", departamento: "" });
    expect(resultado.texto.split("\n")).toHaveLength(4);
    expect(resultado.html).not.toContain('alt="Logo de Empresa A"');
    expect(resultado.html).not.toContain("tel:");
    expect(resultado.html).toContain("Empresa A");
  });

  it("mantém avatar, contatos e marca no HTML, com nome de exemplo enquanto o campo está vazio", () => {
    const { html } = renderizarAssinatura("Empresa A", marca, { ...profissional, nome: "" }, {
      linkedin: "https://www.linkedin.com/company/empresa-a/",
      instagram: "https://www.instagram.com/empresa-a/",
      facebook: "https://outro.example/empresa-a/",
    });
    expect(html).toContain("Seu nome");
    expect(html).toContain(">SN</td>");
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=Goi%C3%A2nia%20%E2%80%93%20GO"');
    expect(html).toContain('href="https://www.linkedin.com/company/empresa-a/"');
    expect(html).toContain('href="https://www.instagram.com/empresa-a/"');
    expect(html).not.toContain("outro.example");
    expect(html).not.toContain("v4company");
  });

  it("preserva as linhas da localização e monta um único destino no mapa", () => {
    const localizacao = "Ed. Comercial\nAv. Central, 30\nGoiânia - GO";
    const { html, texto } = renderizarAssinatura("Empresa A", { ...marca, localizacao }, profissional);
    expect(html).toContain("Ed. Comercial<br>Av. Central, 30<br>Goiânia - GO");
    expect(html).toContain("query=Ed.%20Comercial%2C%20Av.%20Central%2C%2030%2C%20Goi%C3%A2nia%20-%20GO");
    expect(texto).toContain(localizacao);
  });

  it("aceita foto pública voluntária e mantém a alternativa quando a URL é temporária", () => {
    const foto_url = "https://media.empresa.example/pessoa.jpg";
    const comFoto = renderizarAssinatura("Empresa A", marca, { ...profissional, foto_url });
    expect(comFoto.html).toContain(`src="${foto_url}"`);
    expect(comFoto.html).not.toContain(">JA</td>");
    const privada = renderizarAssinatura("Empresa A", marca, {
      ...profissional, foto_url: "https://media.empresa.example/pessoa.jpg?token=temporario",
    });
    expect(privada.html).toContain(">JA</td>");
    expect(privada.html).not.toContain("token=");
  });

  it("inclui na assinatura a URL publicada da foto, sem usar o avatar privado", () => {
    const foto = "https://flow.empresa.example/api/assinatura-foto/assinatura/pessoa/codigo?v=1";
    const { html } = renderizarAssinatura("Empresa A", marca, profissional, {}, { foto });

    expect(html).toContain(`src="${foto}" alt="João &amp; Ana" width="88" height="88"`);
    expect(html).not.toContain(">JA</td>");
  });

  it("usa o logo e a cor do kit no lugar do logo alternativo, sem distorcer a proporção", () => {
    const logo = "https://flow.empresa.example/api/assinatura-logo/empresa-a";
    const icone = logo + "?tipo=icone";
    const kit = { logo, icone, cor: "#244b48" };
    const { html } = renderizarAssinatura("Empresa A", marca, profissional, {}, { ...kit, proporcaoDoLogo: 1 });
    expect(html).toContain(`src="${logo}" alt="Logo de Empresa A" width="48" height="48"`);
    expect(html).toContain('bgcolor="#ffffff"');
    expect(html).toContain('<td width="2" bgcolor="#244b48"');
    expect(html).not.toContain(marca.logo_url);
    const minimo = renderizarAssinatura("Empresa A", marca, profissional, {}, { ...kit, layout: "minimo" });
    expect(minimo.html).toContain(`src="${icone}" alt="Logo de Empresa A"`);
  });

  it("todos os modelos levam os mesmos dados, destinos e aviso", () => {
    const textos = LAYOUTS_ASSINATURA.map((layout) => {
      const { html, texto } = renderizarAssinatura("Empresa A", marca, profissional, { instagram: "@empresa.a" }, { layout });
      for (const trecho of [
        "João &amp; Ana", "Atendimento", "Empresa A", "Goiânia – GO", 'href="tel:+5562999990000"',
        'href="mailto:joao%2Bcomercial@empresa.example"', 'href="https://empresa.example/"',
        'href="https://www.instagram.com/empresa.a"', marca.rodape, "Esta mensagem é confidencial",
      ]) expect(html, `${layout}: ${trecho}`).toContain(trecho);
      expect(html.match(/<table/g)?.length).toBe(html.match(/<\/table>/g)?.length);
      expect(html.match(/<td/g)?.length).toBe(html.match(/<\/td>/g)?.length);
      expect(html).not.toMatch(/undefined|NaN|null/);
      return texto;
    });
    expect(new Set(textos).size).toBe(1);
  });

  it("é uma linha contínua, só com as tags que a referência usa", () => {
    const comQuebras = { ...marca, localizacao: "Ed. Comercial\r\nGoiânia - GO", rodape: "Linha 1\nLinha 2" };
    for (const layout of LAYOUTS_ASSINATURA) {
      const { html } = renderizarAssinatura("Empresa A", comQuebras, { ...profissional, nome: "João\n Silva" }, { instagram: "@empresa.a" }, { layout });
      expect(html, layout).toMatch(/^<table /);
      expect(html, layout).not.toMatch(/[\r\n\u2028\u2029]|<!--/);
      const tags = new Set([...html.matchAll(/<([a-z]+)/g)].map(([, tag]) => tag));
      for (const tag of tags) expect(["table", "tbody", "tr", "td", "a", "img", "br", "strong"], layout).toContain(tag);
    }
  });

  it("espaços, linhas e medidas sobrevivem a programas que descartam estilos", () => {
    for (const layout of LAYOUTS_ASSINATURA) {
      const { html } = renderizarAssinatura("Empresa A", marca, profissional, { instagram: "@empresa.a" }, { layout });
      expect(html, layout).not.toMatch(/<p[ >]|padding:|margin/);
      for (const [imagem] of html.matchAll(/<img [^>]+>/g)) expect(imagem).toMatch(/ width="\d+"/);
    }
  });

  it("mantém textos e ícones legíveis com cores de marca claras", () => {
    const { html } = renderizarAssinatura("Empresa A", marca, profissional, {}, { cor: "#ffd54a", layout: "faixa" });
    expect(html).toContain('bgcolor="#ffd54a"');
    expect(html).toContain("color:#111827;font-family:Arial,sans-serif;font-size:22px");
    const icone = /mail\.png\?cor=([0-9a-f]{6})/.exec(html)?.[1];
    expect(contraste(`#${icone}`, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("aplica o fundo publicado e limita a textura à faixa do logo", () => {
    const url = "https://flow.empresa.example/api/assinatura-logo/assinatura?tipo=padrao";
    const textura = { url, repetida: true };
    const { html } = renderizarAssinatura("Empresa A", marca, profissional, {}, { fundoModelo: "#e5f0e6", textura });
    expect(html).toContain('bgcolor="#e5f0e6"');
    expect(html).toContain("background-repeat:repeat");
    expect(html.indexOf('background="')).toBeGreaterThan(html.indexOf("mailto:"));
    expect(html.indexOf('background="')).toBeLessThan(html.indexOf("Logo de Empresa A"));
    for (const layout of ["cartao", "minimo"] as const) {
      expect(renderizarAssinatura("Empresa A", marca, profissional, {}, { layout, textura }).html).not.toContain("background-image:");
    }
    const escuro = renderizarAssinatura("Empresa A", marca, profissional, {}, { fundoModelo: "#000000" });
    expect(escuro.html).toContain('bgcolor="#ffffff"');
    expect(escuro.html).not.toContain("background-image:");
  });

  it("aproveita o domínio e os perfis cadastrados na ficha sem exigir URLs completas", () => {
    const dados = { ...marca, site: "www.lukre.cnt.br", logo_url: "" };
    expect(camposInstitucionais.parse(dados).site).toBe("https://www.lukre.cnt.br/");
    const { html, texto } = renderizarAssinatura("Lukre", dados, profissional, {
      instagram: "@lukre.cnt",
      linkedin: "www.linkedin.com/company/lukre/",
      tiktok: "@lukre.cnt",
      facebook: "https://facebook.com@outro.example/lukre",
      youtube: "http://youtube.com/@lukre",
    });
    expect(html).toContain('href="https://www.lukre.cnt.br/"');
    expect(html).toContain('href="https://www.instagram.com/lukre.cnt"');
    expect(html).toContain('href="https://www.linkedin.com/company/lukre/"');
    expect(html).toContain('href="https://www.tiktok.com/@lukre.cnt"');
    expect(texto).toContain("https://www.instagram.com/lukre.cnt");
    expect(html).not.toContain("outro.example");
    expect(html).not.toContain("http://youtube.com");
    expect(camposInstitucionais.safeParse({ ...dados, site: "//lukre.cnt.br" }).success).toBe(false);
  });

  it("só mostra os ícones das redes com perfil válido na ficha", () => {
    const { html, texto } = renderizarAssinatura("Lukre", marca, profissional, {
      instagram: "@lukre.cnt", linkedin: "", youtube: null, tiktok: "  ", facebook: "https://outro.example/lukre",
    });
    for (const rede of ["LinkedIn", "YouTube", "TikTok", "Facebook"]) {
      expect(html).not.toContain(`alt="${rede}"`);
      expect(texto).not.toContain(`${rede}:`);
    }
    expect(html).toContain('href="https://www.instagram.com/lukre.cnt"');
    expect(html).toContain('alt="Instagram"');
    expect(html).not.toContain("outro.example");
    expect(texto).toContain("Instagram: https://www.instagram.com/lukre.cnt");
  });

  it("usa ícones em PNG acessíveis fora do app e inclui o texto de proteção da referência", () => {
    const protecao = "Esta mensagem é confidencial e de uso exclusivo do destinatário. Para compartilhá-la, obtenha autorização por escrito do remetente. Se você a recebeu por engano, avise o remetente respondendo a este e-mail e exclua a mensagem.";
    const { html, texto } = renderizarAssinatura("Empresa A", marca, profissional, {
      instagram: "@empresa.a",
    }, { origemDosIcones: "https://flow.empresa.example", cor: "#244b48" });
    expect(html).toContain('<img src="https://flow.empresa.example/api/assinatura-icone/instagram.png?cor=244b48" alt="Instagram" width="24" height="24"');
    expect(html).toContain('<img src="https://flow.empresa.example/api/assinatura-icone/mail.png?cor=244b48" alt="" width="14" height="14"');
    expect(html).toContain(protecao);
    expect(texto).toContain(protecao);
    expect(html).toContain(marca.rodape);
    expect(html).not.toContain("v4-signature.devio.codes");
  });

  it("mantém caracteres que pertencem ao texto e aceita apenas contatos válidos", () => {
    const { html } = renderizarAssinatura("A < B", marca, { ...profissional, cargo: '<Equipe "A">' });
    expect(html).toContain("A &lt; B");
    expect(html).toContain("&lt;Equipe &quot;A&quot;&gt;");
    expect(dadosProfissionais.safeParse({ ...profissional, nome: " " }).success).toBe(false);
    expect(dadosProfissionais.safeParse({ ...profissional, telefone: "x 12345678" }).success).toBe(false);
    expect(dadosProfissionais.safeParse({ ...profissional, email: "endereço" }).success).toBe(false);
  });

  it("aceita PNG/JPEG no domínio institucional e recusa origens alheias, URLs temporárias e formatos diferentes", () => {
    expect(camposInstitucionais.safeParse(marca).success).toBe(true);
    for (const logo_url of [
      "https://outro.example/logo.png",
      "https://empresa.example.outro.example/logo.png",
      "https://empresa.example/logo.png?token=temporario",
      "https://empresa.example/storage/v1/object/sign/brand/logo.png",
      "https://empresa.example/logo.svg",
      "http://empresa.example/logo.png",
    ]) {
      expect(camposInstitucionais.safeParse({ ...marca, logo_url }).success).toBe(false);
    }
  });
});
