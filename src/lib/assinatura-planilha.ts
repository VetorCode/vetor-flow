import { strFromU8, unzipSync, zipSync, strToU8 } from "fflate";
import { dadosProfissionais } from "@/lib/assinatura-email";

export const LIMITE_DA_PLANILHA = 200;
const CAMPOS = ["nome", "email", "cargo", "departamento", "telefone", "foto"] as const;
type Campo = (typeof CAMPOS)[number];

// Cabeçalhos aceitos, já sem acento e em minúsculas.
const SINONIMOS: Record<string, Campo> = {
  nome: "nome", "nome completo": "nome", "nome profissional": "nome", name: "nome",
  email: "email", "e-mail": "email", "e mail": "email", mail: "email",
  cargo: "cargo", funcao: "cargo", "cargo/funcao": "cargo", role: "cargo",
  departamento: "departamento", setor: "departamento", area: "departamento",
  telefone: "telefone", celular: "telefone", whatsapp: "telefone", fone: "telefone", phone: "telefone",
  foto: "foto", imagem: "foto", "arquivo da foto": "foto", photo: "foto",
};

export const MODELO_DA_PLANILHA = `﻿nome;email;cargo;departamento;telefone;foto\r\nAna Souza;ana@empresa.com.br;Gerente;Comercial;+55 (62) 99999-0000;ana.jpg\r\n`;

export type PessoaDaPlanilha = {
  linha: number;
  nome: string;
  email: string;
  cargo: string;
  departamento: string;
  telefone: string;
  foto: string;
  erro: string | null;
};

export function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** CSV com vírgula, ponto e vírgula ou tabulação, aspas e quebras de linha dentro de células. */
export function lerCsv(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, "");
  const cabecalho = limpo.split(/\r?\n/, 1)[0] ?? "";
  const separador = [";", ",", "\t"].sort((a, b) => cabecalho.split(b).length - cabecalho.split(a).length)[0];
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = "";
  let aspas = false;
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];
    if (aspas) {
      if (c === '"' && limpo[i + 1] === '"') { celula += '"'; i++; }
      else if (c === '"') aspas = false;
      else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === separador) { linha.push(celula); celula = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpo[i + 1] === "\n") i++;
      linha.push(celula); linhas.push(linha); linha = []; celula = "";
    } else celula += c;
  }
  if (celula || linha.length) { linha.push(celula); linhas.push(linha); }
  return linhas;
}

function xmlParaTexto(xml: string) {
  return xml.replace(/<[^>]+>/g, "").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()] ?? "";
  });
}

function colunaDaCelula(referencia: string) {
  return [...referencia.replace(/\d+$/, "")].reduce((total, letra) => total * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

/** Primeira aba de um .xlsx (Excel ou Google Planilhas), sem fórmulas: só os valores salvos. */
export function lerXlsx(bytes: Uint8Array): string[][] {
  const arquivos = unzipSync(bytes, { filter: ({ name }) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name) });
  const ler = (nome: string) => (arquivos[nome] ? strFromU8(arquivos[nome]) : "");
  const relacao = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(ler("xl/workbook.xml"))?.[1];
  const alvo = relacao && new RegExp(`<Relationship\\b[^>]*Id="${relacao}"[^>]*Target="([^"]+)"`).exec(ler("xl/_rels/workbook.xml.rels"))?.[1];
  const aba = alvo ? `xl/${alvo.replace(/^\/?(xl\/)?/, "")}` : Object.keys(arquivos).filter((nome) => nome.startsWith("xl/worksheets/")).sort()[0];
  const planilha = aba && ler(aba);
  if (!planilha) throw new Error("Não encontrei nenhuma aba nessa planilha.");
  const textos = [...ler("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, si]) =>
    [...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(([, t]) => xmlParaTexto(t)).join(""));
  return [...planilha.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(([, linha]) => {
    const celulas: string[] = [];
    for (const [, atributos, conteudo = ""] of linha.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const referencia = /\br="([A-Z]+\d+)"/.exec(atributos)?.[1];
      const tipo = /\bt="([^"]+)"/.exec(atributos)?.[1];
      const valor = /<v>([\s\S]*?)<\/v>/.exec(conteudo)?.[1] ?? "";
      const texto = tipo === "s" ? textos[Number(valor)] ?? ""
        : tipo === "inlineStr" ? xmlParaTexto(/<is>([\s\S]*?)<\/is>/.exec(conteudo)?.[1] ?? "")
          : xmlParaTexto(valor);
      celulas[referencia ? colunaDaCelula(referencia) : celulas.length] = texto;
    }
    return Array.from(celulas, (celula) => celula ?? "");
  });
}

/** Encontra as colunas pelo cabeçalho e confere cada pessoa como no cadastro individual. */
export function pessoasDaPlanilha(linhas: string[][]) {
  const inicio = linhas.findIndex((linha) => linha.some((celula) => SINONIMOS[semAcento(celula)]));
  if (inicio < 0) return { erro: "Não encontrei os cabeçalhos. A primeira linha precisa ter nome e email." } as const;
  const colunas = new Map<Campo, number>();
  linhas[inicio].forEach((celula, i) => {
    const campo = SINONIMOS[semAcento(celula)];
    if (campo && !colunas.has(campo)) colunas.set(campo, i);
  });
  if (!colunas.has("nome") || !colunas.has("email")) return { erro: "A planilha precisa das colunas nome e email." } as const;

  const pessoas: PessoaDaPlanilha[] = [];
  linhas.slice(inicio + 1).forEach((linha, i) => {
    if (!linha.some((celula) => celula.trim())) return;
    const valor = (campo: Campo) => (colunas.has(campo) ? linha[colunas.get(campo)!] ?? "" : "").replace(/\s+/g, " ").trim();
    const pessoa = Object.fromEntries(CAMPOS.map((campo) => [campo, valor(campo)])) as Record<Campo, string>;
    const validacao = dadosProfissionais.safeParse(pessoa);
    pessoas.push({ linha: inicio + i + 2, ...pessoa, erro: validacao.success ? null : validacao.error.issues[0].message });
  });
  if (!pessoas.length) return { erro: "A planilha não tem nenhuma pessoa abaixo do cabeçalho." } as const;
  if (pessoas.length > LIMITE_DA_PLANILHA) return { erro: `Envie até ${LIMITE_DA_PLANILHA} pessoas por planilha.` } as const;
  const vistos = new Set<string>();
  for (const pessoa of pessoas) {
    const chave = pessoa.email.toLowerCase();
    if (!pessoa.erro && vistos.has(chave)) pessoa.erro = "E-mail repetido na planilha.";
    vistos.add(chave);
  }
  return { pessoas } as const;
}

/** Nome do arquivo sem pasta, acento ou maiúscula, para casar a coluna foto com o arquivo enviado. */
export function chaveDaFoto(nome: string) {
  return semAcento(nome.split(/[\\/]/).pop() ?? "");
}

/** Arquivos .html da fila, com nomes únicos, prontos para baixar num .zip. */
export function zipDasAssinaturas(itens: { nome: string; html: string }[]) {
  const usados = new Map<string, number>();
  const arquivos: Record<string, Uint8Array> = {};
  for (const { nome, html } of itens) {
    const base = semAcento(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "assinatura";
    const vez = (usados.get(base) ?? 0) + 1;
    usados.set(base, vez);
    arquivos[`${vez > 1 ? `${base}-${vez}` : base}.html`] = strToU8(html);
  }
  return zipSync(arquivos, { level: 6 });
}
