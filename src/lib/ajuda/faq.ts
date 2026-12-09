import type { Pergunta } from "./tipos";

export const FAQ: Pergunta[] = [
  // ---------- Equipe: começando ----------
  {
    id: "esqueci-senha",
    pergunta: "Esqueci minha senha. O que faço?",
    resposta:
      "Na tela de entrada, clique em Recuperar senha e informe seu e-mail. Você recebe um link para criar uma senha nova. Se já está dentro do sistema e quer trocar, abra Meu perfil, depois Acesso, e use Criar ou trocar a senha.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "minha-conta",
  },
  {
    id: "convite-nao-chegou",
    pergunta: "O convite não chegou no meu e-mail. E agora?",
    resposta:
      "Olhe a caixa de spam e a aba de promoções. Se não estiver lá, peça para quem gerencia a agência usar Reenviar e-mail em Configurações, Membros e convites. Quem convidou também pode copiar o link do convite e mandar por WhatsApp.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "convidar-pessoas",
  },
  {
    id: "mais-de-uma-agencia",
    pergunta: "Trabalho em mais de uma agência. Como troco entre elas?",
    resposta:
      "No rodapé do menu lateral há o campo Agência. Escolha a outra e clique em Trocar. No celular, esse campo fica em Mais. Cada agência tem os seus próprios clientes, pedidos e cargos.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "menu-e-telas",
  },
  {
    id: "item-menu-sumiu",
    pergunta: "Um item do menu não aparece para mim. Por quê?",
    resposta:
      "O menu mostra só o que o seu cargo permite. Contratos exige a permissão Ver contratos, e Configurações exige gerenciar membros ou configurações da agência. Se você precisa de acesso, peça para quem gerencia a agência ajustar o seu cargo.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "cargos-e-permissoes",
  },
  {
    id: "servico-nao-aparece-menu",
    pergunta:
      "O serviço (Design, Marketing digital...) não aparece no menu. Por quê?",
    resposta:
      "Um serviço só aparece no menu quando algum cliente seu tem um contrato Ativo com itens daquele serviço. Confira se o contrato está com a Situação Ativa e se os itens foram cadastrados. Se o serviço está desativado em Configurações, Serviços e formatos, ele também não aparece.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "criar-contrato",
  },
  {
    id: "instalar-app",
    pergunta: "Existe aplicativo para celular?",
    resposta:
      "Você pode instalar o Vetor Flow na tela inicial do celular. Abra Mais e toque em Instalar o aplicativo. Se o botão não aparecer, use o menu do navegador e escolha Adicionar à tela inicial.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "instalar-aplicativo",
  },
  {
    id: "ver-so-meus",
    pergunta: "Como vejo só o que é meu?",
    resposta:
      "Na Minha semana tudo o que aparece é seu. Na Produção, use o atalho Minhas, no alto da tela.",
    categoria: "comecando",
    publico: "equipe",
    artigo: "minha-semana",
  },

  // ---------- Equipe: clientes ----------
  {
    id: "cliente-nao-aparece",
    pergunta: "Não vejo um cliente na lista. Ele foi apagado?",
    resposta:
      "Provavelmente não. Quem não tem a permissão Ver todos os clientes só enxerga os clientes em que está na equipe. Peça a quem gerencia para incluir você na aba Equipe da ficha do cliente.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "ficha-do-cliente",
  },
  {
    id: "cliente-varias-marcas",
    pergunta:
      "O cliente tem duas ou mais marcas. Crio um cliente para cada uma?",
    resposta:
      "Não. Cadastre as marcas dentro do mesmo cliente, na aba Contratos, no bloco Marcas do cliente. Assim cada marca tem a sua cor e os seus limites no contrato, e a triagem pede a marca de cada peça.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "marcas-do-cliente",
  },
  {
    id: "cliente-ve-aviso",
    pergunta: "O cliente vê os avisos que eu cadastro na ficha?",
    resposta:
      "Não. Avisos e o campo Aprovador final são só da equipe. O portal do cliente não mostra nada disso.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "avisos-e-aprovador",
  },
  {
    id: "aviso-bloqueia",
    pergunta: "O aviso do cliente bloqueia o pedido ou a publicação?",
    resposta:
      "Não, ele só avisa. Aparece em destaque na ficha, no pedido e na Produção quando o cliente está filtrado. A decisão continua com a equipe.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "avisos-e-aprovador",
  },
  {
    id: "dar-acesso-cliente",
    pergunta: "Como dou acesso ao portal para o cliente?",
    resposta:
      "Abra o cliente, aba Acesso ao portal, escreva o e-mail em Convidar contato, marque o que a pessoa pode fazer e clique em Convidar para o portal. Para uma pessoa só acompanhar, sem aprovar, desmarque Aprova peças.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "acesso-ao-portal",
  },
  {
    id: "remover-acesso-cliente",
    pergunta: "Como tiro o acesso de uma pessoa do cliente?",
    resposta:
      "Na aba Acesso ao portal do cliente, ache a pessoa e use Remover acesso. Convites que ainda não foram aceitos podem ser cancelados na lista de Convites pendentes.",
    categoria: "clientes",
    publico: "equipe",
    artigo: "acesso-ao-portal",
  },

  // ---------- Equipe: contratos ----------
  {
    id: "franquia-acabou",
    pergunta: "A triagem diz que a franquia acabou. O que eu faço?",
    resposta:
      "Depende da regra do item no contrato. Em Pedir autorização, alguém com a permissão Autorizar excedente libera na aba Contratos do cliente e você conclui a triagem de novo. Em Gerar proposta, o sistema pede uma proposta para o excedente. Em Bloquear, é preciso ajustar o contrato antes.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "franquia-e-excedente",
  },
  {
    id: "triagem-sem-contrato",
    pergunta: "A triagem diz que o cliente não tem contrato Ativo.",
    resposta:
      "Abra a aba Contratos do cliente. O contrato precisa estar com a Situação Ativa e com itens cadastrados para os formatos pedidos. Contratos em Rascunho, Encerrados ou Cancelados não valem para a triagem.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "criar-contrato",
  },
  {
    id: "mais-de-um-contrato",
    pergunta: "O cliente pode ter mais de um contrato?",
    resposta:
      "Sim. Por exemplo, um contrato recorrente de redes sociais e um contrato de projeto para uma estratégia ou um site. Na triagem você escolhe qual contrato cobre cada pedido.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "criar-contrato",
  },
  {
    id: "recorrente-vs-projeto",
    pergunta: "Qual a diferença entre contrato recorrente e de projeto?",
    resposta:
      "O recorrente tem franquia que renova (por exemplo, 12 posts por mês). O de projeto tem começo e fim e uma lista de entregáveis com prazo, sem franquia mensal.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "contrato-de-projeto",
  },
  {
    id: "cliente-atrasou",
    pergunta:
      "O cliente atrasou um material do projeto. Como não estourar o prazo?",
    resposta:
      "No contrato de projeto, use Empurrar prazos na seção Atrasos do cliente neste projeto. Informe os dias e o motivo. Os prazos pendentes e o fim do contrato andam junto, e o atraso fica registrado. Exige a permissão Criar e editar contratos.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "contrato-de-projeto",
  },
  {
    id: "mensal-vs-vigencia",
    pergunta: "Qual a diferença entre periodicidade mensal e na vigência toda?",
    resposta:
      "Em Mensal, a quantidade zera todo mês: o que não foi usado não acumula. Em Na vigência toda, a quantidade é um total para o contrato inteiro, usado no seu ritmo.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "criar-contrato",
  },
  {
    id: "item-por-marca",
    pergunta: "Posso dar limites diferentes para cada marca do cliente?",
    resposta:
      "Sim. Ao cadastrar o item do contrato, escolha a marca. Para cada marca você cadastra a quantidade dela. Itens marcados como Cliente todo (sem marca) valem para o cliente inteiro.",
    categoria: "contratos",
    publico: "equipe",
    artigo: "marcas-do-cliente",
  },

  // ---------- Equipe: pedidos ----------
  {
    id: "quem-cria-pedido",
    pergunta: "Quem pode criar um pedido?",
    resposta:
      "Quem tem a permissão Criar pedidos no cargo. O cliente também pode pedir pelo portal, se a agência marcou a permissão Faz pedidos para a pessoa dele.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "criar-pedido",
  },
  {
    id: "quem-tria",
    pergunta: "Quem faz a triagem?",
    resposta:
      "Quem tem a permissão Triar pedidos, em geral o atendimento. O pedido novo gera uma tarefa e o aviso Triagem para essas pessoas.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "triar-pedido",
  },
  {
    id: "mudar-responsavel",
    pergunta: "Como troco quem é o responsável por uma etapa?",
    resposta:
      "Abra a peça, vá nas etapas e escolha outra pessoa em Responsável. A pessoa nova recebe o aviso Escalado.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "etapas-e-tarefas",
  },
  {
    id: "devolver-etapa",
    pergunta: "Como devolvo uma peça para refazer?",
    resposta:
      "Na etapa em que você está, use Devolver para a etapa anterior e explique o que precisa mudar. Quem fez recebe o aviso Devolvida.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "etapas-e-tarefas",
  },
  {
    id: "versao-errada",
    pergunta: "Enviei a versão errada para o cliente. Dá para corrigir?",
    resposta:
      "Envie a versão correta. Ela passa a valer e a anterior fica como Substituída. Se o cliente ainda não decidiu, explique no campo O que mudou nesta versão para ele saber qual é a certa.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "enviar-versao",
  },
  {
    id: "cliente-respondeu-whatsapp",
    pergunta: "O cliente aprovou pelo WhatsApp. Como registro?",
    resposta:
      "Abra a versão e use Decidir pelo cliente. Escolha Aprovar ou Pedir ajuste (neste caso o comentário é obrigatório). Fica registrado que a decisão foi tomada em nome dele.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "enviar-versao",
  },
  {
    id: "tamanho-arquivo",
    pergunta: "Qual o tamanho máximo do arquivo de uma versão?",
    resposta:
      "50 MB por arquivo. Para vídeos maiores, envie um arquivo mais leve para aprovação e guarde o original fora do sistema, ou coloque um link no comentário.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "enviar-versao",
  },
  {
    id: "cancelar-pedido-faq",
    pergunta: "Cancelei um pedido sem querer. Dá para voltar?",
    resposta:
      "O cancelamento encerra as peças e as tarefas. A franquia reservada para elas volta ao contrato. Para retomar o trabalho, crie um novo pedido com o mesmo briefing.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "cancelar-pedido",
  },
  {
    id: "rodada-extra",
    pergunta: "O que significa rodada acima do combinado?",
    resposta:
      "O contrato inclui um número de rodadas de ajuste por peça. Passando disso, a tela mostra quantas rodadas estão acima do combinado, para o atendimento conversar com o cliente sobre refação.",
    categoria: "pedidos",
    publico: "equipe",
    artigo: "rodadas-de-ajuste",
  },

  // ---------- Equipe: produção e painel ----------
  {
    id: "filtros-escondidos",
    pergunta: "Cadê os filtros da Produção?",
    resposta:
      "Ficam recolhidos para a tela não poluir. Clique em + Filtros para abrir. Os atalhos do alto (Minhas, Atrasadas, Este mês, Próximo mês, 1º semestre e 2º semestre) continuam sempre visíveis.",
    categoria: "producao",
    publico: "equipe",
    artigo: "producao",
  },
  {
    id: "calendario-ou-tabela",
    pergunta: "Posso escolher entre calendário e tabela?",
    resposta:
      "Sim. A Produção tem as duas visões. Cada serviço abre na visão que mais combina com ele, e ao filtrar um semestre ou bimestre a tela muda para a tabela, que mostra o período inteiro de uma vez.",
    categoria: "producao",
    publico: "equipe",
    artigo: "producao",
  },
  {
    id: "compartilhar-filtro",
    pergunta: "Como mando para um colega a mesma tela filtrada?",
    resposta:
      "Os filtros ficam no endereço da página. Copie o link da barra do navegador e envie.",
    categoria: "producao",
    publico: "equipe",
    artigo: "producao",
  },
  {
    id: "painel-vazio",
    pergunta: "Meu Painel tem poucos blocos. Está faltando alguma coisa?",
    resposta:
      "O Painel mostra os blocos que fazem sentido para o seu cargo: gestão, atendimento ou equipe. Quem gerencia vê mais blocos, como Carga da equipe.",
    categoria: "producao",
    publico: "equipe",
    artigo: "painel",
  },
  {
    id: "alertas-painel",
    pergunta:
      "Como mudo quando o Painel alerta atraso ou cliente sem responder?",
    resposta:
      "Em Configurações, aba Painel. Quem gerencia a agência ajusta os limites de refação, atraso crítico, triagem parada e cliente sem responder.",
    categoria: "producao",
    publico: "equipe",
    artigo: "configurar-painel",
  },
  {
    id: "mensagem-painel",
    pergunta: "O que é a saudação com clima e mensagem no Painel?",
    resposta:
      "É um bom-dia personalizado com o seu nome, a previsão do tempo da sua região e uma mensagem motivacional ou versículo do dia. O local vem da sua conexão e não é guardado no seu cadastro.",
    categoria: "producao",
    publico: "equipe",
    artigo: "painel",
  },

  // ---------- Equipe: configurações ----------
  {
    id: "criar-cargo",
    pergunta: "Como crio um cargo novo?",
    resposta:
      "Configurações, Cargos. Digite o nome, marque as permissões e salve. Depois use o cargo ao convidar pessoas. Só quem tem a permissão Gerenciar membros e cargos altera cargos.",
    categoria: "configuracoes",
    publico: "equipe",
    artigo: "cargos-e-permissoes",
  },
  {
    id: "novo-formato",
    pergunta: "Como crio um formato novo, como Reels ou Carrossel?",
    resposta:
      "Configurações, Serviços e formatos. Dentro do serviço certo, escreva o nome em Novo formato e use Adicionar formato. Abra o formato e monte as tarefas, com quem faz e quantos dias úteis leva.",
    categoria: "configuracoes",
    publico: "equipe",
    artigo: "servicos-e-formatos",
  },
  {
    id: "prazo-peca",
    pergunta: "De onde vêm os prazos de cada etapa?",
    resposta:
      "Das tarefas do formato, em Configurações, Serviços e formatos. Cada tarefa tem um prazo em dias úteis.",
    categoria: "configuracoes",
    publico: "equipe",
    artigo: "servicos-e-formatos",
  },

  // ---------- Cliente (portal) ----------
  {
    id: "c-nao-vejo-peca",
    pergunta: "Fiz um pedido e não vejo as peças. Cadê?",
    resposta:
      "Enquanto a agência está criando, você acompanha só a fase do pedido (Recebido ou Em produção). A peça aparece na tela de Aprovações quando está pronta para você aprovar.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-andamento",
  },
  {
    id: "c-aprovar",
    pergunta: "Como aprovo uma peça?",
    resposta:
      "Em Aprovações, abra a peça que está em Aguardando sua aprovação, confira o arquivo e clique em Aprovar.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-aprovar",
  },
  {
    id: "c-pedir-ajuste",
    pergunta: "Como peço uma mudança na peça?",
    resposta:
      "Abra a peça, escreva no comentário o que precisa mudar e clique em Pedir ajuste. O comentário é obrigatório. Reúna tudo em um único pedido de ajuste.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-aprovar",
  },
  {
    id: "c-sem-botao-aprovar",
    pergunta: "Não aparece o botão de aprovar. Por quê?",
    resposta:
      "A agência define o que cada pessoa pode fazer. Se o seu acesso é só para acompanhar, o botão Aprovar não aparece. Peça à agência para liberar a permissão Aprova peças para você.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-primeiros-passos",
  },
  {
    id: "c-sem-botao-pedido",
    pergunta: "Não aparece o botão Fazer um pedido.",
    resposta:
      "Ele só aparece para quem tem a permissão Faz pedidos. Fale com a agência para liberar.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-novo-pedido",
  },
  {
    id: "c-senha",
    pergunta: "Esqueci minha senha.",
    resposta:
      "Na tela de entrada, clique em Recuperar senha, informe seu e-mail e siga o link que você vai receber.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-conta",
  },
  {
    id: "c-ajuste-limite",
    pergunta: "Posso pedir quantos ajustes eu quiser?",
    resposta:
      "O contrato com a agência define quantas rodadas de ajuste estão incluídas em cada peça. Por isso vale reunir todas as mudanças de uma peça em um único pedido de ajuste. Em caso de dúvida, fale com o seu atendimento.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-aprovar",
  },
  {
    id: "c-ver-contrato",
    pergunta: "Posso ver o que está no meu contrato?",
    resposta:
      "Se a agência liberar a permissão Vê contrato e franquia para você, sim. Caso contrário, peça ao seu atendimento um resumo.",
    categoria: "portal",
    publico: "cliente",
  },
  {
    id: "c-relatorio-mensal",
    pergunta: "Onde vejo o relatório do mês?",
    resposta:
      "Em Relatórios, no menu. Lá você escolhe o mês, vê os gráficos e baixa o PDF. A agência também pode avisar você todo mês quando o relatório novo estiver pronto.",
    categoria: "portal",
    publico: "cliente",
    artigo: "portal-relatorio",
  },
];
