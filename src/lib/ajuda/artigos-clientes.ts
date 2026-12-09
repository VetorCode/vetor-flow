import type { Artigo } from "./tipos";

export const ARTIGOS_CLIENTES: Artigo[] = [
  {
    slug: "cadastrar-cliente",
    titulo: "Cadastrar um cliente",
    resumo:
      "Crie a ficha de um cliente novo e saiba o que preencher em seguida.",
    categoria: "clientes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar clientes",
    minutos: 2,
    blocos: [
      {
        t: "passos",
        itens: [
          "No menu, abra Clientes.",
          "Use o botão Criar cliente e preencha os dados básicos.",
          "Salve. O sistema abre a ficha do cliente, com várias abas.",
          "Siga a ordem sugerida: Equipe, Marca, Contatos, Contratos e, quando for o caso, Acesso ao portal.",
        ],
      },
      {
        t: "dica",
        texto:
          "Um cliente só ganha serviço no menu depois de ter um contrato ativo com itens daquele serviço. Se o serviço não aparece, confira primeiro o contrato.",
      },
    ],
    veja: ["ficha-do-cliente", "criar-contrato"],
  },
  {
    slug: "ficha-do-cliente",
    titulo: "As abas da ficha do cliente",
    resumo:
      "Para que serve cada aba: Dados, Equipe, Marca, Contatos, Planejamento e as demais.",
    categoria: "clientes",
    publico: "equipe",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "Ao abrir um cliente, as abas ficam no alto da ficha. Cada uma guarda uma parte do cadastro:",
      },
      {
        t: "lista",
        itens: [
          "Dados: informações do cliente, aprovador final e os avisos.",
          "Equipe: quem da agência atende o cliente. Quem não tem a permissão Ver todos os clientes só enxerga os clientes em que está nesta equipe.",
          "Marca: identidade do cliente (cores, fontes) e as plataformas e redes onde ele aparece.",
          "Contatos: pessoas do cliente com quem a agência fala.",
          "Planejamento: planos semestrais e mensais, com os temas de cada período.",
          "Datas: datas comemorativas do cliente, com lembrete para a equipe.",
          "Acesso ao portal: quem do cliente entra no sistema para aprovar peças.",
          "Contratos: o que foi contratado, as marcas do cliente e os entregáveis dos projetos.",
          "Arquivos: documentos e arquivos do cliente.",
          "Histórico: registro do que aconteceu na conta.",
        ],
      },
    ],
    veja: ["avisos-e-aprovador", "planejamento-do-cliente", "acesso-ao-portal"],
  },
  {
    slug: "avisos-e-aprovador",
    titulo: "Avisos do cliente e aprovador final",
    resumo:
      "Deixe recados importantes visíveis para a equipe e registre quem dá a palavra final.",
    categoria: "clientes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar clientes",
    minutos: 2,
    blocos: [
      { t: "titulo", texto: "Aprovador final" },
      {
        t: "p",
        texto:
          "Na aba Dados do cliente há o campo Aprovador final. Escreva o nome de quem decide por último as peças daquele cliente. Assim ninguém precisa perguntar toda vez.",
      },
      { t: "titulo", texto: "Avisos" },
      {
        t: "p",
        texto:
          "Um aviso é um recado que a equipe precisa ver sempre que mexer com aquele cliente. Exemplos: o cliente está em viagem até dia 20, não publicar nada sem aprovação do diretor, a campanha mudou de nome.",
      },
      {
        t: "passos",
        itens: [
          "Abra o cliente e fique na aba Dados.",
          "Na seção Avisos, escreva o título e o texto. Se o aviso tem validade, escolha a data limite.",
          "Salve. O aviso aparece em destaque na ficha, na tela do pedido e na Produção quando você filtra por esse cliente.",
          "Quando deixar de valer, use Encerrar.",
        ],
      },
      {
        t: "aviso",
        texto:
          "O aviso só informa, não bloqueia nada. E só a equipe vê: o cliente não enxerga os avisos no portal.",
      },
    ],
  },
  {
    slug: "marcas-do-cliente",
    titulo: "Marcas dentro de um cliente",
    resumo:
      "Quando o cliente tem várias marcas, cada uma ganha cor e limites próprios.",
    categoria: "clientes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar clientes",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "Alguns clientes têm mais de uma marca, como uma empresa com duas linhas de produtos. Em vez de criar clientes separados, cadastre as marcas dentro do mesmo cliente.",
      },
      {
        t: "passos",
        itens: [
          "Abra o cliente e entre na aba Contratos.",
          "No bloco Marcas do cliente, informe o nome e a cor e use Adicionar marca.",
          "Ao cadastrar os itens do contrato, escolha de qual marca é cada item, ou Cliente todo (sem marca) quando vale para todas.",
          "Para tirar uma marca de uso, arquive. As peças antigas continuam com ela.",
        ],
      },
      {
        t: "p",
        texto:
          "Quando o cliente tem marcas, a triagem do pedido pede a marca de cada peça. O consumo do contrato é contado marca por marca, então cada uma tem os seus limites.",
      },
      {
        t: "dica",
        texto:
          "A cor da marca aparece nas peças, para você bater o olho e saber de qual marca é.",
      },
    ],
    veja: ["criar-contrato", "triar-pedido"],
  },
  {
    slug: "planejamento-do-cliente",
    titulo: "Planejamento do cliente: planos e temas",
    resumo:
      "Monte o plano semestral ou mensal com temas e veja os temas nas peças.",
    categoria: "clientes",
    publico: "equipe",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "O planejamento organiza o ano do cliente em planos. Cada plano tem temas, e cada tema tem uma cor. Depois, ao triar ou abrir uma peça, você escolhe o tema dela.",
      },
      {
        t: "passos",
        itens: [
          "Abra o cliente e entre na aba Planejamento.",
          "Escolha o Ano.",
          "Em Novo plano, escolha Semestral ou Mensal e use Criar plano.",
          "Dentro do plano, use Adicionar tema e dê um nome ao tema.",
          "Salve.",
        ],
      },
      {
        t: "p",
        texto:
          "Na Produção, os temas aparecem como um pontinho colorido na tabela e no calendário. Com um cliente filtrado, há também o link Planejamento do cliente dentro dos filtros.",
      },
    ],
    veja: ["producao"],
  },
  {
    slug: "datas-comemorativas",
    titulo: "Datas comemorativas do cliente",
    resumo:
      "Cadastre aniversários e datas importantes e receba o lembrete antes.",
    categoria: "clientes",
    publico: "equipe",
    minutos: 1,
    blocos: [
      {
        t: "passos",
        itens: [
          "Abra o cliente e entre na aba Datas.",
          "Em Adicionar data, informe o nome e o dia.",
          "Marque Todo ano se a data se repete.",
          "Use Adicionar.",
        ],
      },
      {
        t: "p",
        texto:
          "A equipe do cliente recebe um aviso do tipo Data do cliente, e as próximas datas aparecem no Painel.",
      },
    ],
  },
  {
    slug: "acesso-ao-portal",
    titulo: "Dar acesso do cliente ao portal",
    resumo:
      "Convide quem do cliente aprova as peças e controle quem pode aprovar.",
    categoria: "clientes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar clientes",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "O portal é a área onde o cliente vê o andamento dos pedidos, aprova peças ou pede ajuste e faz pedidos novos. A pessoa do cliente entra com e-mail e senha, como a equipe.",
      },
      {
        t: "passos",
        itens: [
          "Abra o cliente e entre na aba Acesso ao portal.",
          "Em Convidar contato, digite o e-mail da pessoa.",
          "Marque o que ela pode fazer (veja a lista abaixo).",
          "Use Convidar para o portal. Ela recebe um e-mail com o link de acesso, cria a senha e já cai no portal.",
        ],
      },
      { t: "titulo", texto: "O que a pessoa pode fazer" },
      {
        t: "lista",
        itens: [
          "Faz pedidos (marcado por padrão).",
          "Comenta (marcado por padrão).",
          "Aprova peças (marcado por padrão). Sem isso, a pessoa só acompanha.",
          "Vê contrato e franquia (desmarcado por padrão).",
          "Vê resultados (desmarcado por padrão).",
        ],
      },
      {
        t: "p",
        texto:
          "Enquanto a pessoa não aceita, o convite aparece em Convites pendentes, onde dá para Reenviar e-mail, copiar o link ou Cancelar. Para mudar as permissões depois, ajuste as caixas e use Salvar. Para tirar o acesso, use Remover acesso.",
      },
    ],
    veja: ["portal-primeiros-passos", "enviar-versao"],
  },
  {
    slug: "criar-contrato",
    titulo: "Criar um contrato recorrente e seus itens",
    resumo: "Defina o que o cliente contratou e quanto pode pedir por mês.",
    categoria: "contratos",
    publico: "equipe",
    quem: "Cargo com a permissão Criar e editar contratos",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "O contrato é o que dá limite ao pedido. Cada item do contrato diz: qual formato, quantas peças e a cada quanto tempo isso renova. Um cliente pode ter mais de um contrato, cada um com os seus serviços.",
      },
      {
        t: "passos",
        itens: [
          "Abra o cliente, aba Contratos, e use Criar contrato.",
          "Preencha o Título, escolha o Tipo Recorrente (franquia mensal), o Início da vigência, o Fim da vigência e a Cobrança (Mensal fixo, Por entrega ou Avulso).",
          "Salve. O contrato nasce como Rascunho.",
          "Em Adicionar item, escolha o formato (por exemplo, post de feed), a Quantidade e a Periodicidade. Defina também Avisar em (%) e Se passar do limite. Depois use Salvar item.",
          "Se o cliente tem marcas, escolha a marca do item ou Cliente todo (sem marca).",
          "Quando estiver tudo certo, mude a Situação para Ativo e use Salvar contrato.",
        ],
      },
      { t: "titulo", texto: "Periodicidade do item" },
      {
        t: "lista",
        itens: [
          "Mensal (zera todo mês): a quantidade vale para cada mês.",
          "Na vigência toda: a quantidade é um total para o contrato inteiro.",
          "Avulso: sem renovação.",
        ],
      },
      { t: "titulo", texto: "Situação do contrato" },
      {
        t: "p",
        texto:
          "Os status são Rascunho, Ativo, Encerrado e Cancelado. Só o contrato Ativo conta para a franquia e faz o serviço aparecer no menu.",
      },
    ],
    veja: ["franquia-e-excedente", "contrato-de-projeto", "marcas-do-cliente"],
  },
  {
    slug: "franquia-e-excedente",
    titulo: "Franquia, alerta e excedente",
    resumo:
      "Como o sistema conta o que foi usado e o que acontece quando passa do contratado.",
    categoria: "contratos",
    publico: "equipe",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "A barra de franquia, no contrato, mostra quanto de cada item já foi reservado (peças em produção) e consumido (peças entregues) em relação ao contratado.",
      },
      {
        t: "lista",
        itens: [
          "Dentro da franquia: tudo certo.",
          "Perto do limite: passou do percentual de alerta definido no item.",
          "Excedente sem autorização: passou do contratado e ainda ninguém autorizou.",
          "Excedente autorizado: passou, mas alguém com permissão liberou.",
        ],
      },
      { t: "titulo", texto: "O que acontece ao passar do contratado" },
      {
        t: "p",
        texto:
          "A conferência acontece na triagem do pedido. Se a quantidade pedida passa do contratado e o excedente ainda não foi autorizado, a triagem não conclui e o sistema mostra uma mensagem. O que fazer depende da regra de excedente do item, definida em Se passar do limite:",
      },
      {
        t: "lista",
        itens: [
          "Pedir autorização: alguém com a permissão Autorizar excedente libera o excedente na aba Contratos do cliente. Depois, volte ao pedido e conclua a triagem de novo.",
          "Gerar proposta: o sistema avisa que a franquia acabou e que é preciso gerar uma proposta para o excedente.",
          "Bloquear: o contrato não aceita excedente. Para seguir, é preciso ajustar o contrato primeiro.",
        ],
      },
      {
        t: "p",
        texto:
          "As peças liberadas além do contrato ficam marcadas com o selo Excedente na tela do pedido.",
      },
    ],
    veja: ["criar-contrato"],
  },
  {
    slug: "contrato-de-projeto",
    titulo: "Contrato de projeto: entregáveis e prazos",
    resumo:
      "Para trabalhos com começo e fim, como uma estratégia ou um site, com entregáveis e datas.",
    categoria: "contratos",
    publico: "equipe",
    quem: "Cargo com a permissão Criar e editar contratos",
    minutos: 4,
    blocos: [
      {
        t: "p",
        texto:
          "Nem todo contrato é mensal. Um projeto tem prazos combinados entre as partes e uma lista de entregáveis. Ao criar o contrato, escolha o tipo Projeto.",
      },
      {
        t: "passos",
        itens: [
          "Na aba Contratos do cliente, crie o contrato com o Tipo Projeto (entregáveis com prazo).",
          "Na seção Entregáveis do projeto, use Adicionar para cada entrega, com o nome (por exemplo, Diagnóstico e pesquisa) e o prazo. Você pode informar a data ou quantos dias depois do início ela vence. Também é possível deixar Sem prazo.",
          "Conforme as entregas acontecem, marque cada uma como feita.",
        ],
      },
      {
        t: "p",
        texto:
          "Cada entregável mostra um selo: Atrasado, ou Vence em N dias quando está chegando. Assim você não perde prazo.",
      },
      { t: "titulo", texto: "Quando o cliente atrasa" },
      {
        t: "p",
        texto:
          "Se o cliente demora para responder ou entregar um material, o projeto inteiro anda. Na seção Atrasos do cliente neste projeto, informe quantos dias e o motivo (por exemplo, Material da Enredo não enviado) e use Empurrar prazos. O sistema empurra os prazos que ainda não foram cumpridos e o fim do contrato, e guarda o registro do atraso.",
      },
      {
        t: "aviso",
        texto:
          "Empurrar prazos só existe para contratos de projeto e exige a permissão Criar e editar contratos. Entregáveis já marcados como feitos não mudam de data.",
      },
    ],
    veja: ["criar-contrato"],
  },
];
