import type { Artigo } from "./tipos";

export const ARTIGOS_PEDIDOS: Artigo[] = [
  {
    slug: "criar-pedido",
    titulo: "Criar um pedido",
    resumo:
      "Registre uma solicitação de trabalho com briefing, prazo e referências.",
    categoria: "pedidos",
    publico: "equipe",
    quem: "Cargo com a permissão Criar pedidos",
    minutos: 3,
    blocos: [
      {
        t: "passos",
        itens: [
          "Clique em Novo pedido, no alto do menu (ou abra Pedidos e use o botão de novo pedido).",
          "Escolha o cliente.",
          "Preencha o Título do pedido e o Briefing: explique o que precisa ser feito, onde vai ser usado e qualquer detalhe importante.",
          "Informe o Objetivo, a Prioridade (Baixa, Normal, Alta ou Urgente) e a Complexidade (P, M, G ou GG).",
          "Defina o Mês de referência e o Prazo prometido ao cliente.",
          "Em Referências, cole links ou anexe Arquivos de referência.",
          "Salve. O pedido nasce no estado Triagem e o atendimento recebe uma tarefa para triar.",
        ],
      },
      {
        t: "dica",
        texto:
          "Um briefing bom evita refação. Diga para quem é, qual o objetivo, onde será publicado e o que não pode faltar. Anexe exemplos do que o cliente gosta.",
      },
      {
        t: "p",
        texto:
          "Os pedidos também podem chegar do próprio cliente, pelo portal. Eles aparecem na lista de Pedidos da mesma forma, em Triagem.",
      },
    ],
    veja: ["triar-pedido", "referencias-e-arquivos"],
  },
  {
    slug: "triar-pedido",
    titulo: "Triar um pedido e criar as peças",
    resumo:
      "Transforme o pedido em peças, escolhendo formato, marca, datas e contrato.",
    categoria: "pedidos",
    publico: "equipe",
    quem: "Cargo com a permissão Triar pedidos",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "A triagem é o momento em que o atendimento lê o pedido e decide o que será produzido. Ao concluir, o sistema cria as peças, reserva a franquia do contrato e cria as tarefas de cada etapa.",
      },
      {
        t: "passos",
        itens: [
          "Abra o pedido pela lista de Pedidos ou pela notificação Triagem.",
          "Confira o briefing e as referências.",
          "Na seção de triagem, escolha o Contrato que vai cobrir o trabalho.",
          "Em cada linha, escolha o Formato (eles vêm agrupados por serviço), a quantidade e, se quiser, o título, a plataforma (por exemplo, Instagram) e a data de publicação.",
          "Se o cliente tem marcas, escolha a marca de cada linha.",
          "Use Adicionar formato para incluir outras linhas.",
          "Confira o resumo e clique em Triar e criar N peças.",
        ],
      },
      {
        t: "aviso",
        texto:
          "O cliente precisa ter um contrato Ativo. Sem ele, a triagem avisa e oferece o link para a aba Contratos do cliente.",
      },
      {
        t: "p",
        texto:
          "Se a quantidade pedida passar do que o contrato inclui, a triagem não conclui e mostra o que fazer. Veja o artigo sobre franquia e excedente.",
      },
      {
        t: "p",
        texto:
          "Depois da triagem, o pedido passa para Em produção e cada peça ganha as tarefas das suas etapas.",
      },
    ],
    veja: ["franquia-e-excedente", "etapas-e-tarefas"],
  },
  {
    slug: "etapas-e-tarefas",
    titulo: "Etapas e tarefas de uma peça",
    resumo:
      "Como a peça anda: quem faz cada etapa, como concluir e como devolver.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "Cada peça segue uma sequência de etapas definida pelo formato dela (em Configurações, Serviços e formatos). Cada etapa é uma tarefa com um responsável, e há três tipos: Trabalho, Aprovação interna e Aprovação do cliente.",
      },
      {
        t: "passos",
        itens: [
          "Abra a peça pela Minha semana, pelo pedido ou pela Produção.",
          "Na seção de etapas, veja em qual etapa a peça está e quem é o Responsável.",
          "Para atribuir ou trocar o responsável, escolha a pessoa. Quem é escalado recebe o aviso Escalado.",
          "Para etapas com prazo, defina o prazo da tarefa.",
          "Quando terminar, conclua a etapa. A próxima pessoa recebe o aviso Sua vez.",
        ],
      },
      { t: "titulo", texto: "Reabrir uma peça aprovada" },
      {
        t: "p",
        texto:
          "Se o cliente aprovou por engano, a gestão e o atendimento usam Reabrir peça, no cabeçalho da peça. Escolha a etapa de trabalho para onde ela volta e explique o que precisa mudar: quem faz essa etapa recebe o aviso Devolvida. A versão aprovada deixa de valer e as etapas seguintes voltam a aguardar. Não conta como ajuste do cliente. Peça já publicada ou concluída não reabre.",
      },
      { t: "titulo", texto: "Devolver para a etapa anterior" },
      {
        t: "p",
        texto:
          "Se quem revisa percebe que precisa de ajuste, use Devolver para a etapa anterior. A etapa volta para quem fez, que recebe o aviso Devolvida junto com a explicação do que mudar. Escreva com clareza o que precisa ser ajustado.",
      },
      {
        t: "dica",
        texto:
          "A aprovação interna revisa a etapa de trabalho imediatamente anterior (briefing, conteúdo ou arquivo). Revisar antes de enviar ao cliente evita rodadas de ajuste.",
      },
      {
        t: "p",
        texto:
          "Quem tem a permissão Concluir tarefa de qualquer cargo pode concluir uma etapa que não é sua, por exemplo quando a pessoa responsável está ausente.",
      },
    ],
    veja: ["status-da-peca", "enviar-versao", "comentarios-e-mencoes"],
  },
  {
    slug: "status-da-peca",
    titulo: "Status da peça e do pedido: o que cada um significa",
    resumo: "Glossário dos estados do pedido, da peça, da tarefa e da versão.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 3,
    blocos: [
      { t: "titulo", texto: "Estado do pedido" },
      {
        t: "lista",
        itens: [
          "Triagem: foi criado e ainda não virou peças.",
          "Em produção: as peças estão sendo feitas.",
          "Concluído: todas as peças terminaram.",
          "Cancelado: o pedido foi cancelado.",
        ],
      },
      { t: "titulo", texto: "Status da peça" },
      {
        t: "lista",
        itens: [
          "Em produção: está sendo criada.",
          "Revisão interna: a agência está revisando antes de enviar ao cliente.",
          "Aprovação do cliente: a versão foi enviada e espera o cliente.",
          "Em ajuste: o cliente pediu mudanças e a equipe está ajustando.",
          "Aprovada: o cliente aprovou.",
          "Publicada: já foi ao ar.",
          "Concluída: tudo encerrado.",
          "Cancelada: não será mais feita.",
        ],
      },
      { t: "titulo", texto: "Status da tarefa (etapa)" },
      {
        t: "lista",
        itens: [
          "Aguardando: ainda não chegou a vez.",
          "Em andamento: é a etapa atual.",
          "Concluída e Cancelada.",
        ],
      },
      { t: "titulo", texto: "Estado da versão" },
      {
        t: "lista",
        itens: [
          "Interna: só a equipe vê.",
          "Aguardando o cliente: foi enviada e espera a decisão.",
          "Aprovada.",
          "Ajuste pedido: o cliente quer mudanças.",
          "Substituída: uma versão mais nova tomou o lugar.",
        ],
      },
    ],
  },
  {
    slug: "enviar-versao",
    titulo: "Enviar uma versão para o cliente aprovar",
    resumo:
      "Suba o arquivo, descreva o que mudou e acompanhe a decisão do cliente.",
    categoria: "pedidos",
    publico: "equipe",
    quem: "Cargo com a permissão Enviar versão para o cliente",
    minutos: 3,
    blocos: [
      {
        t: "passos",
        itens: [
          "Abra a peça, na etapa de envio ou aprovação do cliente.",
          "Escolha o arquivo (até 50 MB). Se escolher o errado, use Remover.",
          "No campo O que mudou nesta versão, escreva um resumo curto. É a primeira coisa que o cliente lê.",
          "Envie. A versão fica Aguardando o cliente, a peça passa para Aprovação do cliente e quem aprova recebe o aviso Para aprovar.",
        ],
      },
      {
        t: "p",
        texto:
          "Quando o cliente decide, a peça muda sozinha: aprovada segue em frente, e com pedido de ajuste volta para Em ajuste, com o comentário dele visível para a equipe.",
      },
      { t: "titulo", texto: "Decidir pelo cliente" },
      {
        t: "p",
        texto:
          "Se o cliente respondeu fora do sistema, por exemplo por mensagem, a gestão pode registrar a decisão na própria versão, em Decidir pelo cliente. Informe o comentário (obrigatório quando for pedido de ajuste) e use Aprovar ou Pedir ajuste.",
      },
      {
        t: "aviso",
        texto:
          "Use Decidir pelo cliente só quando houver uma resposta real do cliente. Ela fica registrada no histórico como decisão tomada em nome dele.",
      },
    ],
    veja: ["rodadas-de-ajuste"],
  },
  {
    slug: "rodadas-de-ajuste",
    titulo: "Rodadas de ajuste",
    resumo:
      "Como o sistema conta os pedidos de ajuste e o que é uma rodada acima do combinado.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "Cada vez que o cliente pede ajuste em uma peça, conta uma rodada. O contrato define quantas rodadas estão incluídas por peça.",
      },
      {
        t: "p",
        texto:
          "Na tela da peça aparece, por exemplo, Rodada de ajuste 1 de 2. Passando do combinado, o texto muda para algo como 3ª rodada de ajuste (1 acima do combinado). Isso ajuda o atendimento a conversar com o cliente sobre refação com dados na mão.",
      },
      {
        t: "p",
        texto:
          "No Painel, o limite de refação é configurável (veja Configurar o Painel).",
      },
    ],
    veja: ["configurar-painel"],
  },
  {
    slug: "referencias-e-arquivos",
    titulo: "Briefing, referências e arquivos",
    resumo:
      "Onde ficam o briefing, os links e os arquivos de referência de pedido e peça.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 2,
    blocos: [
      {
        t: "lista",
        itens: [
          "Briefing do pedido: texto geral, escrito na criação do pedido.",
          "Briefing da peça: detalhes de uma peça específica, na própria peça.",
          "Referências do pedido: links e arquivos que valem para todas as peças.",
          "Referências da peça: o que vale só para uma peça.",
          "Arquivos da peça: o material de trabalho e as versões.",
          "Arquivos do cliente: documentos fixos, como manual de marca, na aba Arquivos da ficha.",
        ],
      },
      {
        t: "p",
        texto:
          "Para adicionar uma referência, abra o pedido ou a peça, cole o link e, se for um arquivo, use Anexar arquivo.",
      },
    ],
  },
  {
    slug: "comentarios-e-mencoes",
    titulo: "Comentários e menções",
    resumo: "Converse dentro da peça e chame alguém com @.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Na peça há uma área de Comentários. Escreva o recado e use Comentar. Para chamar uma pessoa, cite o nome dela: ela recebe o aviso Comentário e, na Minha semana, a menção aparece em Menções novas.",
      },
      {
        t: "p",
        texto:
          "Para apagar um comentário seu, use Remover comentário. Prefira comentar na peça a mandar mensagem por fora: assim o histórico fica junto do trabalho.",
      },
    ],
  },
  {
    slug: "cancelar-pedido",
    titulo: "Editar ou cancelar um pedido",
    resumo:
      "Ajuste os dados do pedido ou cancele quando ele não vai mais acontecer.",
    categoria: "pedidos",
    publico: "equipe",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Na tela do pedido, altere o que precisar e use Salvar pedido. Para encerrar um pedido que não vai seguir, use Cancelar pedido.",
      },
      {
        t: "aviso",
        texto:
          "Cancelar o pedido cancela todas as peças que ainda não foram concluídas, encerra as tarefas pendentes e devolve a reserva delas à franquia do contrato. Uma peça já concluída só pode ser cancelada pela gestão, e nesse caso o consumo é estornado.",
      },
    ],
  },
  {
    slug: "producao",
    titulo: "Produção: calendário, tabela e filtros",
    resumo:
      "Veja todas as peças por data e ache o que importa com poucos cliques.",
    categoria: "producao",
    publico: "equipe",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "A Produção mostra as peças por data de publicação, em duas visões: Calendário e Tabela. Cada serviço que aparece no menu (por exemplo, Marketing digital) abre a Produção já filtrada por ele e já na visão que mais combina com aquele trabalho. O Marketing digital abre no calendário, o Marketing estratégico em tabela.",
      },
      { t: "titulo", texto: "Atalhos do alto da tela" },
      {
        t: "lista",
        itens: [
          "Minhas: só o que é seu.",
          "Atrasadas: prazo vencido.",
          "Este mês e Próximo mês.",
          "1º semestre e 2º semestre: ao clicar, a tela muda para a visão de tabela para você enxergar o período inteiro.",
        ],
      },
      { t: "titulo", texto: "Mais filtros" },
      {
        t: "p",
        texto:
          "Para não poluir a tela, os demais filtros ficam recolhidos. Clique em + Filtros para abrir: cliente, tema, plataforma, bimestre, status e outros. Quando um cliente está filtrado, o link Planejamento do cliente aparece ali dentro e os avisos dele surgem no topo.",
      },
      {
        t: "dica",
        texto:
          "O endereço da página guarda seus filtros. Copie o link e mande para um colega para ele ver exatamente a mesma tela.",
      },
    ],
    veja: ["planejamento-do-cliente", "avisos-e-aprovador"],
  },
  {
    slug: "painel",
    titulo: "Entendendo o Painel",
    resumo: "O que cada bloco do Painel mostra e quando agir.",
    categoria: "producao",
    publico: "equipe",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "O Painel abre com uma saudação, o clima da sua região e uma mensagem do dia. Depois vêm os blocos de gestão:",
      },
      {
        t: "lista",
        itens: [
          "Saúde das parcerias: o risco de ruído por cliente e o que fazer para proteger a parceria.",
          "Atenção agora: alertas de atraso, refação e espera, do mais grave ao mais leve (como triagem parada e cliente sem responder).",
          "Peças por etapa: quantas peças estão em cada etapa do fluxo, para achar gargalos.",
          "Carga da equipe: tarefas em aberto e atrasadas por pessoa.",
          "Próximas datas dos clientes: datas comemorativas chegando.",
        ],
      },
      {
        t: "p",
        texto:
          "Nem todo bloco aparece para todo mundo: o Painel mostra o que faz sentido para o seu cargo (gestão, atendimento ou equipe). Quem gerencia a agência também define a partir de quando cada alerta dispara.",
      },
    ],
    veja: ["configurar-painel", "datas-comemorativas"],
  },
];
