/** Saudação, mensagem do dia e descrição do clima para o topo do painel. */

export type MensagemDoDia = { texto: string; ref?: string };

/** Versículos na tradução Almeida Revista e Corrigida (domínio público) e frases próprias. */
export const MENSAGENS: MensagemDoDia[] = [
  { texto: "Confia ao Senhor as tuas obras, e os teus pensamentos serão estabelecidos.", ref: "Provérbios 16:3" },
  { texto: "Um bom briefing hoje evita três refações amanhã." },
  { texto: "Entrega o teu caminho ao Senhor; confia nele, e ele o fará.", ref: "Salmos 37:5" },
  { texto: "Constância vence talento quando o talento descansa." },
  { texto: "E tudo quanto fizerdes, fazei-o de coração, como ao Senhor e não aos homens.", ref: "Colossenses 3:23" },
  { texto: "Pequenos avanços de hoje viram o portfólio de amanhã." },
  { texto: "Este é o dia que fez o Senhor; regozijemo-nos e alegremo-nos nele.", ref: "Salmos 118:24" },
  { texto: "Quem escuta o cliente com atenção já fez metade da criação." },
  { texto: "Tudo quanto te vier à mão para fazer, faze-o conforme as tuas forças.", ref: "Eclesiastes 9:10" },
  { texto: "Feito e bem feito vale mais do que perfeito e parado." },
  { texto: "Esforça-te, e tem bom ânimo; não temas, nem te espantes, porque o Senhor teu Deus é contigo.", ref: "Josué 1:9" },
  { texto: "Clareza no começo, tranquilidade no fim." },
  { texto: "Melhor é serem dois do que um, porque têm melhor paga do seu trabalho.", ref: "Eclesiastes 4:9" },
  { texto: "Prazo combinado é promessa feita: cumpra com orgulho." },
  { texto: "Viste a um homem diligente na sua obra? Perante reis será posto.", ref: "Provérbios 22:29" },
  { texto: "Respire, organize a fila e comece pelo que mais importa." },
  { texto: "E não nos cansemos de fazer o bem, porque a seu tempo ceifaremos, se não houvermos desfalecido.", ref: "Gálatas 6:9" },
  { texto: "A qualidade que ninguém vê hoje é a reputação que todos verão amanhã." },
  { texto: "Posso todas as coisas em Cristo que me fortalece.", ref: "Filipenses 4:13" },
  { texto: "Cada peça aprovada é um cliente mais confiante." },
  { texto: "Onde não há conselho, os projetos se dissipam; mas com a multidão de conselheiros se confirmam.", ref: "Provérbios 15:22" },
  { texto: "Erros são rascunhos de acertos: ajuste e siga." },
  { texto: "Não temas, porque eu sou contigo; não te assombres, porque eu sou o teu Deus.", ref: "Isaías 41:10" },
  { texto: "O melhor momento para pedir ajuda é antes de o prazo apertar." },
  { texto: "Não vos inquieteis pelo dia de amanhã, porque o dia de amanhã cuidará de si mesmo.", ref: "Mateus 6:34" },
  { texto: "Trabalho em equipe é combinar o jeito de chegar ao mesmo lugar." },
  { texto: "Confirma sobre nós a obra das nossas mãos; sim, confirma a obra das nossas mãos.", ref: "Salmos 90:17" },
  { texto: "Um dia de cada vez, uma entrega de cada vez." },
  { texto: "Boas ideias gostam de gente que começa." },
];

/** Hora (0 a 23) e data (AAAA-MM-DD) agora num fuso. */
export function momentoNoFuso(fuso: string, agora = new Date()) {
  let fusoValido = fuso;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: fuso });
  } catch {
    fusoValido = "America/Sao_Paulo";
  }
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: fusoValido,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora);
  const pega = (t: string) => partes.find((p) => p.type === t)?.value ?? "0";
  return {
    hora: Number(pega("hour")),
    data: `${pega("year")}-${pega("month")}-${pega("day")}`,
    fuso: fusoValido,
  };
}

/** Saudação pelo horário, leve e sem exageros. */
export function saudacaoDaHora(hora: number, nome: string) {
  if (hora < 5) return `Olá, ${nome}! Coruja da madrugada por aqui?`;
  if (hora < 12) return `Bom dia, ${nome}!`;
  if (hora < 18) return `Boa tarde, ${nome}!`;
  return `Boa noite, ${nome}!`;
}

/** A mesma mensagem para todo mundo no dia, trocando a cada dia. */
export function mensagemDoDia(data: string): MensagemDoDia {
  const [a, m, d] = data.split("-").map(Number);
  const dias = Math.floor(Date.UTC(a, m - 1, d) / 86_400_000);
  return MENSAGENS[((dias % MENSAGENS.length) + MENSAGENS.length) % MENSAGENS.length];
}

export type TipoClima = "sol" | "noite" | "parcial" | "nublado" | "neblina" | "garoa" | "chuva" | "neve" | "trovoada";

/** Códigos de tempo da Open-Meteo (WMO) em português. */
export function climaDoCodigo(codigo: number, dia: boolean): { texto: string; tipo: TipoClima } {
  if (codigo === 0) return dia ? { texto: "Céu limpo", tipo: "sol" } : { texto: "Céu limpo", tipo: "noite" };
  if (codigo === 1 || codigo === 2) return { texto: "Poucas nuvens", tipo: "parcial" };
  if (codigo === 3) return { texto: "Nublado", tipo: "nublado" };
  if (codigo === 45 || codigo === 48) return { texto: "Neblina", tipo: "neblina" };
  if (codigo >= 51 && codigo <= 57) return { texto: "Garoa", tipo: "garoa" };
  if ((codigo >= 61 && codigo <= 67) || (codigo >= 80 && codigo <= 82)) return { texto: "Chuva", tipo: "chuva" };
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return { texto: "Neve", tipo: "neve" };
  if (codigo >= 95) return { texto: "Trovoada", tipo: "trovoada" };
  return { texto: "Tempo instável", tipo: "nublado" };
}
