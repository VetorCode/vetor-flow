import type { Artigo } from "./tipos";

export const ARTIGOS_PORTAL: Artigo[] = [
  {
    slug: "portal-relatorio",
    titulo: "Ver o relatório do mês",
    resumo: "Os resultados do mês em um painel, com PDF para baixar.",
    categoria: "portal",
    publico: "cliente",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Todo mês a agência pode liberar o relatório do mês anterior. Quando isso acontece, você recebe um aviso no sistema (e, se a agência ativou, um e-mail com o PDF). Toque no aviso, ou abra Relatórios no menu, para ver os gráficos.",
      },
      {
        t: "p",
        texto:
          "Na página do relatório você troca o mês e baixa o PDF na posição vertical ou horizontal.",
      },
      {
        t: "aviso",
        texto:
          "Não vê o menu Relatórios ou a página fica vazia? Peça à agência para ligar a opção Vê resultados no seu acesso.",
      },
    ],
    veja: ["portal-andamento"],
  },
  {
    slug: "portal-primeiros-passos",
    titulo: "Primeiros passos no portal do cliente",
    resumo: "Como entrar, o que você vê e para que serve cada parte.",
    categoria: "portal",
    publico: "cliente",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "O portal é o lugar onde você acompanha o que a agência está produzindo para a sua empresa, aprova as peças e faz novos pedidos.",
      },
      {
        t: "passos",
        itens: [
          "Abra o e-mail de convite que a agência enviou e clique no link.",
          "Crie a sua senha e complete o seu perfil.",
          "Você chega em Aprovações, a tela inicial do portal.",
        ],
      },
      {
        t: "p",
        texto:
          "Em Aprovações as peças aparecem em três grupos: Aguardando sua aprovação, Em ajuste e Aprovadas e publicadas. Peças que ainda estão sendo criadas não aparecem como peça: você acompanha só a fase do pedido.",
      },
      {
        t: "aviso",
        texto:
          "O que você pode fazer depende das permissões que a agência marcou para você, como fazer pedidos, comentar e aprovar. Se algum botão não aparece, fale com a agência.",
      },
    ],
    veja: ["portal-aprovar", "portal-novo-pedido"],
  },
  {
    slug: "portal-aprovar",
    titulo: "Aprovar uma peça ou pedir ajuste",
    resumo: "Veja a peça, aprove ou diga o que precisa mudar.",
    categoria: "portal",
    publico: "cliente",
    minutos: 2,
    blocos: [
      {
        t: "passos",
        itens: [
          "Em Aprovações, abra uma peça do grupo Aguardando sua aprovação. Você também chega nela pelo aviso Para aprovar.",
          "Veja o arquivo e leia o resumo O que mudou nesta versão.",
          "Se estiver tudo certo, clique em Aprovar.",
          "Se precisar mudar algo, escreva o que deve ser ajustado no campo de comentário e clique em Pedir ajuste.",
        ],
      },
      {
        t: "aviso",
        texto:
          "Para pedir ajuste o comentário é obrigatório. Seja específico: diga o que mudar e, se possível, onde (por exemplo, trocar a foto principal ou corrigir o preço no segundo parágrafo).",
      },
      {
        t: "p",
        texto:
          "Depois que você decide, a agência é avisada. Em caso de ajuste, a peça vai para o grupo Em ajuste e volta para você aprovar quando a nova versão estiver pronta.",
      },
      {
        t: "dica",
        texto:
          "Junte todos os ajustes de uma peça em um único pedido. Cada pedido de ajuste conta como uma rodada, e o contrato define quantas rodadas estão incluídas.",
      },
    ],
    veja: ["portal-andamento"],
  },
  {
    slug: "portal-andamento",
    titulo: "Acompanhar o andamento de uma peça",
    resumo: "Entenda os passos que a peça percorre até ficar pronta.",
    categoria: "portal",
    publico: "cliente",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto: "Na página da peça você vê um andamento com cinco passos:",
      },
      {
        t: "lista",
        itens: [
          "Recebido: a agência recebeu o seu pedido.",
          "Em criação: a agência está criando a peça (ou fazendo os ajustes que você pediu).",
          "Revisão da agência: a equipe revisa antes de enviar para você.",
          "Aguardando você: a peça espera a sua aprovação.",
          "Concluída: aprovada e finalizada.",
        ],
      },
      {
        t: "p",
        texto:
          "Para o pedido como um todo, a fase aparece como Recebido, Em produção, Para aprovar ou Concluído.",
      },
    ],
  },
  {
    slug: "portal-novo-pedido",
    titulo: "Fazer um pedido novo",
    resumo: "Peça um trabalho para a agência direto pelo portal.",
    categoria: "portal",
    publico: "cliente",
    minutos: 2,
    blocos: [
      {
        t: "passos",
        itens: [
          "Na tela inicial do portal, clique em Fazer um pedido.",
          "Em Para qual empresa?, escolha a empresa (aparece se você atende mais de uma).",
          "Escreva o Título do pedido, por exemplo, Post para o Dia do Campo.",
          "Em O que você precisa?, descreva o que quer, para onde vai (Instagram, folder etc.) e qualquer detalhe importante.",
          "Se quiser, preencha o Objetivo, o Prazo desejado e os Links de referência (um por linha).",
          "Envie. A agência recebe o pedido e avisa quando começar.",
        ],
      },
      {
        t: "dica",
        texto:
          "Quanto mais claro o pedido, menos idas e vindas. Mande exemplos do que você gosta e diga para quem a peça é.",
      },
      {
        t: "aviso",
        texto:
          "O botão de novo pedido só aparece para quem tem a permissão de fazer pedidos. O prazo desejado é uma preferência: a agência confirma o prazo possível.",
      },
    ],
    veja: ["portal-andamento"],
  },
  {
    slug: "portal-conta",
    titulo: "Sua conta no portal",
    resumo: "Atualize seu perfil, troque a senha e saia com segurança.",
    categoria: "portal",
    publico: "cliente",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Clique na sua foto (ou iniciais) no menu para abrir Meu perfil. Lá você atualiza seus dados e, na parte de acesso, cria ou troca a senha. Esqueceu a senha? Na tela de entrada use Recuperar senha.",
      },
    ],
  },
];
