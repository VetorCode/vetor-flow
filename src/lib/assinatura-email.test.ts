import { describe, expect, it } from "vitest";
import { camposInstitucionais, dadosProfissionais, renderizarAssinatura } from "./assinatura-email";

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
    expect(html).toContain('href="mailto:joao%2Bcomercial@empresa.example"');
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
    expect(resultado.texto.split("\n")).toHaveLength(3);
    expect(resultado.html).not.toContain("<img");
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
    expect(html).toContain('aria-label="Sem foto"');
    expect(html).toContain("border-left:");
    expect(html).toContain("border-top:");
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=Goi%C3%A2nia%20%E2%80%93%20GO"');
    expect(html).toContain('href="https://www.linkedin.com/company/empresa-a/"');
    expect(html).toContain('href="https://www.instagram.com/empresa-a/"');
    expect(html).not.toContain("outro.example");
    expect(html).not.toContain("v4company");
  });

  it("aceita foto pública voluntária e mantém a alternativa quando a URL é temporária", () => {
    const foto_url = "https://media.empresa.example/pessoa.jpg";
    const comFoto = renderizarAssinatura("Empresa A", marca, { ...profissional, foto_url });
    expect(comFoto.html).toContain(`src="${foto_url}"`);
    expect(comFoto.html).not.toContain('aria-label="Sem foto"');
    const privada = renderizarAssinatura("Empresa A", marca, {
      ...profissional, foto_url: "https://media.empresa.example/pessoa.jpg?token=temporario",
    });
    expect(privada.html).toContain('aria-label="Sem foto"');
    expect(privada.html).not.toContain("token=");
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
