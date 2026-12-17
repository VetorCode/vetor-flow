import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { iconeColorido } from "./assinatura-icones";
import { LIMITE_DO_GMAIL } from "./assinatura-email";
import { LAYOUTS_ASSINATURA } from "./assinatura-modelo";
import { conteudoPublicado, pastaDaAssinatura, renderizarPublicada, type ConteudoPublicado } from "./assinatura-publicada";

const supabase = "https://abcdefghijklmnopqrst.supabase.co";
const pasta = pastaDaAssinatura("07240cb1-18dd-40fd-8875-60a95e94eaa2", "7e1ff37d-7e0d-4883-a85f-dc8a49e67947");
const base = `${supabase}/storage/v1/object/public/assinaturas/${pasta}`;
const pessoa = {
  nome: "Ana Carolina de Albuquerque Vasconcelos", email: "ana.carolina.vasconcelos@empresa.example",
  cargo: "Gerente de Relacionamento", departamento: "Comercial", telefone: "+55 (62) 99999-0000",
};
const conteudo: ConteudoPublicado = {
  empresa: "Empresa Contabilidade", site: "https://www.empresa.example/", logo_url: "",
  localizacao: "Ed. Comercial, Sala 12\nAv. Central, 371\nGoiânia - GO", rodape: "Atendimento de segunda a sexta, das 8h às 18h.",
  redes: { instagram: "@empresa", linkedin: "www.linkedin.com/company/empresa/", youtube: "@empresa", tiktok: "@empresa", facebook: "https://facebook.com/empresa" },
  layout: "editorial", cor: "#315050", fundo: "#ffffff", textura: "padrao", proporcaoDoLogo: 2.26,
  imagens: { foto: true, logo: true, icone: true },
};

describe("assinatura publicada", () => {
  it.each(LAYOUTS_ASSINATURA)("modelo %s: toda imagem vem da pasta pública e o HTML cabe no Gmail", (layout) => {
    const { html, icones } = renderizarPublicada({ ...conteudo, layout }, pessoa, pasta, supabase);
    const enderecos = [...html.matchAll(/<img src="([^"]+)"/g)].map(([, endereco]) => endereco);
    expect(enderecos.length).toBeGreaterThan(5);
    const hospedados = ["foto", "logo", "icone", "textura", ...icones].map((arquivo) => `${base}/${arquivo}.png`);
    for (const endereco of enderecos) expect(hospedados).toContain(endereco);
    expect(html).not.toMatch(/\/api\/assinatura|localhost|127\.0\.0\.1|blob:|data:/);
    expect(html.length).toBeLessThan(LIMITE_DO_GMAIL);
  });

  it("lista exatamente os ícones que o HTML usa", () => {
    for (const layout of LAYOUTS_ASSINATURA) {
      const { html, icones } = renderizarPublicada({ ...conteudo, layout }, pessoa, pasta, supabase);
      const usados = [...html.matchAll(/assinaturas\/[^"]+\/([a-z]+)\.png/g)].map(([, arquivo]) => arquivo)
        .filter((arquivo) => !["foto", "logo", "icone", "textura"].includes(arquivo));
      expect(new Set(icones)).toEqual(new Set(usados));
    }
  });

  it("recusa conteúdo fora do formato", () => {
    expect(conteudoPublicado.safeParse(conteudo).success).toBe(true);
    expect(conteudoPublicado.safeParse({ ...conteudo, cor: "red;background:url(x)" }).success).toBe(false);
    expect(conteudoPublicado.safeParse({}).success).toBe(false);
  });

  it("pinta o ícone na cor pedida", async () => {
    const { data } = await sharp(await iconeColorido("mail.png", "315050")).raw().toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]]).toEqual([0x31, 0x50, 0x50]);
  });
});
