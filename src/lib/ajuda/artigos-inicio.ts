import type { Artigo } from "./tipos";

export const ARTIGOS_INICIO: Artigo[] = [
  {
    slug: "como-funciona",
    titulo: "Como o Vetor Flow funciona, do pedido à aprovação",
    resumo:
      "O caminho completo: cliente, contrato, pedido, peças, etapas, versão e aprovação.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "O Vetor Flow organiza o trabalho da agência em uma sequência. Entender essa sequência ajuda a achar qualquer coisa no sistema.",
      },
      {
        t: "passos",
        itens: [
          "Cliente: é a empresa atendida. Tudo gira em torno dela (menu Clientes).",
          "Contrato: diz o que o cliente contratou e quanto pode pedir por mês (aba Contratos da ficha do cliente).",
          "Pedido: é a solicitação de trabalho. Pode ser criado pela equipe ou pelo próprio cliente no portal.",
          "Triagem: o atendimento lê o pedido e define as peças (posts, vídeos, artes) e quem cuida de cada uma.",
          "Peças e etapas: cada peça segue etapas, como briefing, criação e aprovação interna. Cada etapa vira uma tarefa para alguém.",
          "Versão: quando a peça está pronta, a equipe envia o arquivo para o cliente.",
          "Aprovação: o cliente aprova ou pede ajuste. Aprovada, a peça segue para publicação e conclusão.",
        ],
      },
      {
        t: "dica",
        texto:
          "Para onde olhar no dia a dia: Minha semana mostra o que é seu, Produção mostra tudo por data e o Painel mostra onde a agência precisa de atenção.",
      },
    ],
    veja: ["menu-e-telas", "criar-pedido", "status-da-peca"],
  },
  {
    slug: "primeiro-acesso",
    titulo: "Primeiro acesso: convite, senha e perfil",
    resumo:
      "Como entrar pela primeira vez, criar sua senha e completar o perfil.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 2,
    blocos: [
      {
        t: "passos",
        itens: [
          "Abra o e-mail de convite que a agência enviou e clique no link.",
          "Confirme o convite e crie sua senha.",
          "Preencha seu perfil (nome e, se quiser, foto). O sistema pede isso antes de liberar as telas.",
          "Pronto: você cai na tela inicial, a Minha semana.",
        ],
      },
      {
        t: "p",
        texto:
          "Se você ainda não tem convite e quer criar uma agência nova, entre em Começar e escolha Criar uma agência nova. Se você já tem convites esperando, eles aparecem nessa mesma tela, em Ver convite.",
      },
      {
        t: "aviso",
        texto:
          "Esqueceu a senha? Na tela de entrada, use Recuperar senha. O sistema envia um link para o seu e-mail.",
      },
    ],
    veja: ["minha-conta", "convidar-pessoas"],
  },
  {
    slug: "menu-e-telas",
    titulo: "Conhecendo o menu e as telas principais",
    resumo: "O que existe em cada item do menu e onde fica no celular.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 3,
    blocos: [
      { t: "titulo", texto: "Grupo Trabalho" },
      {
        t: "lista",
        itens: [
          "Painel: visão da agência, com saúde das parcerias, atenção agora, peças por etapa, carga da equipe e próximas datas.",
          "Minha semana: o que depende de você, em quatro grupos (Atrasadas, Para hoje, Esperando o cliente, Menções novas).",
          "Notificações: avisos sobre pedidos, tarefas e menções. O número ao lado mostra quantas você ainda não leu.",
          "Pedidos: lista de todos os pedidos, com busca e filtros.",
          "Produção: as peças por data, em calendário ou tabela.",
          "Serviços (Design, Marketing digital etc.): aparecem logo abaixo de Produção, só os que algum cliente seu tem em contrato ativo. Cada um abre a Produção já filtrada.",
        ],
      },
      { t: "titulo", texto: "Grupo Gestão" },
      {
        t: "lista",
        itens: [
          "Clientes: cadastro e ficha de cada cliente.",
          "Contratos: visão de todos os contratos. Aparece ativo só para cargos com a permissão Ver contratos.",
          "Configurações: aparece só para quem gerencia membros ou configurações da agência.",
        ],
      },
      { t: "titulo", texto: "No celular" },
      {
        t: "p",
        texto:
          "No celular o menu fica numa barra na parte de baixo da tela. O que não cabe nela está em Mais: notificações, clientes, contratos, configurações, seu perfil, troca de agência, instalar o aplicativo e sair.",
      },
      {
        t: "dica",
        texto:
          "No computador você pode recolher o menu lateral para ficar só com ícones e ganhar espaço na tela.",
      },
      {
        t: "p",
        texto:
          "Se você trabalha em mais de uma agência, o campo Agência no rodapé do menu (ou em Mais) permite trocar. Clique em Trocar depois de escolher.",
      },
    ],
    veja: ["minha-semana", "producao", "painel"],
  },
  {
    slug: "minha-semana",
    titulo: "Usando a Minha semana",
    resumo:
      "Sua lista de trabalho: o que está atrasado, o que vence hoje e o que espera o cliente.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "A Minha semana é a primeira tela depois do login. Ela mostra só as tarefas que são suas.",
      },
      {
        t: "lista",
        itens: [
          "Atrasadas: o prazo já passou. Comece por aqui.",
          "Para hoje: vencem hoje.",
          "Esperando o cliente: você já fez a sua parte e o cliente precisa aprovar.",
          "Menções novas: alguém citou você em um comentário.",
        ],
      },
      {
        t: "passos",
        itens: [
          "Abra a tarefa clicando nela. A peça abre numa janela com briefing, arquivos, comentários e etapas.",
          "Faça o trabalho e envie o arquivo (quando a etapa pedir).",
          "Conclua a etapa. A próxima pessoa da fila é avisada automaticamente.",
        ],
      },
      {
        t: "dica",
        texto:
          "Na primeira vez que você entrar por convite, o sistema pode pedir para criar a senha aqui mesmo, no aviso Crie sua senha.",
      },
    ],
    veja: ["etapas-e-tarefas", "comentarios-e-mencoes"],
  },
  {
    slug: "instalar-aplicativo",
    titulo: "Instalar o Vetor Flow no celular",
    resumo: "Deixe o sistema como um aplicativo na tela inicial do celular.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 1,
    blocos: [
      {
        t: "passos",
        itens: [
          "No celular, abra Mais (na barra de baixo).",
          "Procure o bloco Instalar o aplicativo e toque nele.",
          "Confirme. O ícone do Vetor Flow aparece na tela inicial.",
        ],
      },
      {
        t: "aviso",
        texto:
          "Se o botão de instalar não aparecer, use o menu do navegador e escolha Adicionar à tela inicial. No iPhone isso é feito pelo Safari, no botão de compartilhar.",
      },
    ],
  },
  {
    slug: "minha-conta",
    titulo: "Minha conta: perfil, senha e notificações",
    resumo: "Atualize seus dados, troque a senha e escolha o que quer receber.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "Clique na sua foto (ou iniciais) no rodapé do menu, ou em Mais no celular, e abra Meu perfil. A conta tem três partes:",
      },
      {
        t: "lista",
        itens: [
          "Dados: nome, foto e suas informações pessoais. O CPF, se você informar, só você vê.",
          "Acesso: e-mail de entrada, agências e cargos que você tem, e a opção Criar ou trocar a senha.",
          "Notificações: escolha quais avisos você quer receber.",
        ],
      },
      {
        t: "dica",
        texto:
          "Notificações ligadas demais viram ruído. Deixe ativos os avisos de tarefa e de menção, que são os que pedem ação.",
      },
    ],
    veja: ["notificacoes"],
  },
  {
    slug: "notificacoes",
    titulo: "Notificações: o que chega e como ler",
    resumo: "Entenda os avisos do sino e como limpar a lista.",
    categoria: "comecando",
    publico: "equipe",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Cada aviso traz uma etiqueta que diz do que se trata. O menu Notificações mostra a lista, e o número ao lado do nome indica as não lidas.",
      },
      {
        t: "lista",
        itens: [
          "Sua vez: a etapa anterior terminou e agora cabe a você.",
          "Escalado: alguém colocou você como responsável por uma etapa.",
          "Devolvida: uma etapa voltou para você refazer ou ajustar.",
          "Comentário: alguém comentou ou citou você.",
          "Triagem: há um pedido novo para triar.",
          "Para aprovar: uma versão foi enviada e espera a aprovação do cliente (quem aprova pelo cliente recebe este).",
          "Data do cliente: lembrete de uma data comemorativa cadastrada na ficha do cliente.",
        ],
      },
      {
        t: "p",
        texto:
          "Clicar no aviso leva direto para a peça e a etapa certas. Para ajustar quais avisos você recebe, vá em Meu perfil e abra Notificações.",
      },
    ],
    veja: ["minha-conta"],
  },
];
