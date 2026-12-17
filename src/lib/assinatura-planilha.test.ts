import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { chaveDaFoto, lerCsv, lerXlsx, MODELO_DA_PLANILHA, pessoasDaPlanilha, zipDasAssinaturas } from "./assinatura-planilha";

function xlsx(linhas: string[][]) {
  const textos: string[] = [];
  const celula = (valor: string, coluna: number, linha: number) => {
    const ref = String.fromCharCode(65 + coluna) + linha;
    if (/^\d+$/.test(valor)) return `<c r="${ref}"><v>${valor}</v></c>`;
    textos.push(valor.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
    return `<c r="${ref}" t="s"><v>${textos.length - 1}</v></c>`;
  };
  const corpo = linhas.map((linha, i) => `<row r="${i + 1}">${linha.map((valor, j) => valor ? celula(valor, j, i + 1) : "").join("")}</row>`).join("");
  return zipSync({
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Equipe" sheetId="1" r:id="rId9"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId9" Type="worksheet" Target="worksheets/equipe.xml"/></Relationships>'),
    "xl/worksheets/equipe.xml": strToU8(`<worksheet><sheetData>${corpo}</sheetData></worksheet>`),
    "xl/sharedStrings.xml": strToU8(`<sst>${textos.map((t) => `<si><t>${t}</t></si>`).join("")}</sst>`),
  });
}

describe("planilha de assinaturas", () => {
  it("lê o Excel pela aba certa, com colunas vazias e texto especial", () => {
    const linhas = lerXlsx(xlsx([
      ["Nome", "E-mail", "", "Função", "Celular", "Foto"],
      ["João & Ana", "joao@empresa.com.br", "", "Diretor <Comercial>", "5562999990000", "joao.JPG"],
    ]));
    expect(linhas[1]).toEqual(["João & Ana", "joao@empresa.com.br", "", "Diretor <Comercial>", "5562999990000", "joao.JPG"]);
    const lidas = pessoasDaPlanilha(linhas);
    expect("pessoas" in lidas && lidas.pessoas?.[0]).toMatchObject({ linha: 2, cargo: "Diretor <Comercial>", telefone: "5562999990000", foto: "joao.JPG", erro: null });
  });

  it("lê o CSV do Excel brasileiro e o modelo que a tela oferece", () => {
    const csv = '﻿nome;email;cargo\r\n"Silva; Ana";ana@empresa.com.br;"Gerente ""Sênior"""\r\n\r\n';
    expect(lerCsv(csv)).toEqual([["nome", "email", "cargo"], ["Silva; Ana", "ana@empresa.com.br", 'Gerente "Sênior"'], [""]]);
    const modelo = pessoasDaPlanilha(lerCsv(MODELO_DA_PLANILHA));
    expect("pessoas" in modelo && modelo.pessoas).toHaveLength(1);
    expect(lerCsv("Nome,Email\nAna,ana@x.com.br")[1]).toEqual(["Ana", "ana@x.com.br"]);
  });

  it("marca o erro de cada linha sem descartar as boas", () => {
    const lidas = pessoasDaPlanilha([
      ["nome", "email", "telefone"],
      ["Ana", "ana@empresa.com.br", ""],
      ["", "sem-nome@empresa.com.br", ""],
      ["Bruno", "isso não é e-mail", ""],
      ["Carla", "ANA@empresa.com.br", ""],
      ["Davi", "davi@empresa.com.br", "abc"],
    ]);
    expect("pessoas" in lidas && lidas.pessoas?.map(({ linha, erro }) => [linha, Boolean(erro)])).toEqual([
      [2, false], [3, true], [4, true], [5, true], [6, true],
    ]);
  });

  it("recusa planilha sem as colunas obrigatórias ou grande demais", () => {
    expect(pessoasDaPlanilha([["nome", "cargo"], ["Ana", "x"]])).toHaveProperty("erro");
    expect(pessoasDaPlanilha([["a", "b"]])).toHaveProperty("erro");
    const grande = [["nome", "email"], ...Array.from({ length: 201 }, (_, i) => [`P${i}`, `p${i}@x.com.br`])];
    expect(pessoasDaPlanilha(grande)).toHaveProperty("erro");
  });

  it("casa a foto pelo nome do arquivo, sem pasta, acento ou maiúscula", () => {
    expect(chaveDaFoto("Fotos/JOSÉ Silva.JPG")).toBe(chaveDaFoto("josé silva.jpg"));
  });

  it("gera um .html por pessoa, com nomes únicos", () => {
    const arquivos = unzipSync(zipDasAssinaturas([
      { nome: "Ana Souza", html: "<table>a</table>" }, { nome: "Ana Souza", html: "<table>b</table>" }, { nome: "José", html: "<table>c</table>" },
    ]));
    expect(Object.keys(arquivos).sort()).toEqual(["ana-souza-2.html", "ana-souza.html", "jose.html"]);
    expect(new TextDecoder().decode(arquivos["jose.html"])).toBe("<table>c</table>");
  });
});
