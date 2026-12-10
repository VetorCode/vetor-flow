/**
 * Tour de primeiros passos: os passos que o dono de uma agência nova percorre,
 * onde cada um fica no sistema e como saber se já foi feito.
 */

export type ChavePasso =
  "identidade" | "servicos" | "equipe" | "cliente" | "contrato" | "pedido";

export type Passo = {
  chave: ChavePasso;
  titulo: string;
  texto: string;
  /** Onde fica, no caminho que a pessoa faz com o mouse. */
  onde: string;
  href: string;
  /** Rótulo do botão. */
  acao: string;
};

export const PASSOS: Passo[] = [
  {
    chave: "identidade",
    titulo: "Identidade da agência",
    texto:
      "Suba a logo e escolha a cor da sua agência. Elas aparecem na capa dos relatórios e no portal do cliente.",
    onde: "Configurações › Identidade",
    href: "/configuracoes/identidade",
    acao: "Abrir Identidade",
  },
  {
    chave: "servicos",
    titulo: "Serviços e etapas de produção",
    texto:
      "Os serviços, formatos e etapas já vêm prontos. Confira e ajuste nome, ícone, cor e prazos ao seu jeito.",
    onde: "Configurações › Serviços e formatos",
    href: "/configuracoes/servicos",
    acao: "Ver serviços",
  },
  {
    chave: "equipe",
    titulo: "Equipe e cargos",
    texto:
      "Convide as pessoas por link e dê um cargo a cada uma: o cargo decide o que ela vê e faz.",
    onde: "Configurações › Membros e convites",
    href: "/configuracoes/membros",
    acao: "Convidar equipe",
  },
  {
    chave: "cliente",
    titulo: "Primeiro cliente",
    texto:
      "Cadastre o cliente, as marcas dele e quem da sua equipe o atende. Depois você convida o cliente para o portal.",
    onde: "Menu › Clientes",
    href: "/clientes",
    acao: "Abrir Clientes",
  },
  {
    chave: "contrato",
    titulo: "Contrato do cliente",
    texto:
      "Dentro do cliente, crie o contrato com os serviços e as quantidades por mês. É ele que controla o que pode ser pedido.",
    onde: "Clientes › (o cliente) › Contratos",
    href: "/clientes",
    acao: "Escolher o cliente",
  },
  {
    chave: "pedido",
    titulo: "Primeiro pedido",
    texto:
      "Crie um pedido. A triagem o transforma em peças com tarefas, prazos e responsáveis.",
    onde: "Menu › Pedidos › Novo pedido",
    href: "/pedidos/novo",
    acao: "Criar pedido",
  },
];

/** Quantidades já cadastradas; cada passo se dá por feito quando a sua é maior que zero. */
export type Contagens = {
  identidade: number;
  /** pessoas ativas na agência, contando o dono */
  membros: number;
  clientes: number;
  contratos: number;
  pedidos: number;
};

/** Feito, não feito, ou nulo quando o passo não tem como ser medido (só conhecer). */
export function passoFeito(chave: ChavePasso, n: Contagens): boolean | null {
  switch (chave) {
    case "identidade":
      return n.identidade > 0;
    case "servicos":
      return null;
    case "equipe":
      return n.membros > 1;
    case "cliente":
      return n.clientes > 0;
    case "contrato":
      return n.contratos > 0;
    case "pedido":
      return n.pedidos > 0;
  }
}

/** Primeiro passo mensurável ainda não feito: é "por onde começar". */
export function proximoPasso(n: Contagens): ChavePasso | null {
  return PASSOS.find((p) => passoFeito(p.chave, n) === false)?.chave ?? null;
}
