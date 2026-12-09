import { PERMISSOES, ROTULOS_PERMISSAO } from "@/lib/permissoes";
import type { Artigo } from "./tipos";

export const ARTIGOS_GESTAO: Artigo[] = [
  {
    slug: "relatorios-mensais",
    titulo: "Relatórios do cliente: ver, baixar PDF e enviar todo mês",
    resumo: "O painel de resultados de cada cliente, o PDF e o envio automático.",
    categoria: "clientes",
    publico: "equipe",
    quem: "Cargo com a permissão Ver relatórios ou Editar clientes",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "Em Relatórios você vê, em formato de painel, o resultado do mês de cada cliente: peças trabalhadas, aprovadas, tempo de resposta, formatos, contratado x usado e entregáveis de projeto.",
      },
      {
        t: "passos",
        itens: [
          "Abra Relatórios no menu e escolha o cliente e o mês.",
          "Para guardar os números como estão, clique em Fechar este mês. O cliente passa a ver essa versão, que não muda mais.",
          "Para mandar ou arquivar, clique em Baixar PDF vertical ou Baixar PDF horizontal.",
        ],
      },
      { t: "titulo", texto: "Logo e cor nos relatórios" },
      {
        t: "p",
        texto:
          "A capa mostra o logo e a cor da agência ao lado do logo e da cor do cliente. Os arquivos ficam no kit de marca, que tem o mesmo padrão para a agência (Configurações > Identidade) e para cada cliente (ficha do cliente, aba Marca): logo principal, variação vertical, variação horizontal, ícone, logo negativo, logo positivo, logo em vetor (AI, Corel, EPS, SVG ou PDF) e manual da marca (PDF ou link). Os logos são em PNG. O relatório escolhe sozinho a versão certa para o fundo: negativo em capa escura, positivo em capa clara.",
      },
      { t: "titulo", texto: "Envio automático" },
      {
        t: "p",
        texto:
          "Na parte de baixo da página, em Envio automático, escolha o dia do mês (1 a 28), o formato do PDF e como avisar. No dia escolhido o sistema fecha o mês anterior, avisa no portal quem do cliente pode ver resultados e envia o PDF por e-mail.",
      },
      {
        t: "aviso",
        texto:
          "Só recebem o aviso e o e-mail os contatos do cliente com a opção Vê resultados ligada. Quem não vê contrato recebe o PDF sem a parte de contratado x usado e entregáveis. O envio por WhatsApp ainda não existe: baixe o PDF e envie pelo seu atendimento.",
      },
    ],
    veja: ["portal-relatorio"],
  },
  {
    slug: "convidar-pessoas",
    titulo: "Convidar pessoas para a agência",
    resumo: "Chame colegas por e-mail ou por link e defina o cargo de cada um.",
    categoria: "configuracoes",
    publico: "equipe",
    quem: "Cargo com a permissão Gerenciar membros e cargos",
    minutos: 2,
    blocos: [
      {
        t: "passos",
        itens: [
          "Abra Configurações e entre em Membros e convites.",
          "Em Convidar pessoa, digite o E-mail da pessoa e escolha o Cargo. Se o cargo for de cliente, escolha também o Cliente.",
          "Envie. A pessoa recebe um e-mail com o link do convite.",
          "Se preferir, copie o link e mande por WhatsApp.",
        ],
      },
      {
        t: "p",
        texto:
          "Convites que ainda não foram aceitos ficam listados na mesma tela, e dá para Reenviar e-mail. Quem aceita cria a senha, completa o perfil e já entra na agência com o cargo escolhido.",
      },
      {
        t: "dica",
        texto:
          "Para mudar o cargo de alguém depois, volte à lista de membros. Para tirar um cargo da pessoa, use o botão Tirar este cargo.",
      },
    ],
    veja: ["cargos-e-permissoes", "primeiro-acesso"],
  },
  {
    slug: "cargos-e-permissoes",
    titulo: "Cargos e permissões",
    resumo:
      "O cargo é a lista do que a pessoa pode fazer. Veja todas as permissões e como montar cargos.",
    categoria: "configuracoes",
    publico: "equipe",
    quem: "Cargo com a permissão Gerenciar membros e cargos",
    minutos: 3,
    blocos: [
      {
        t: "p",
        texto:
          "Cada pessoa da agência tem um cargo, e o cargo define o que ela vê e faz. Cargos sem permissões extras, como Designer e Redator, concluem as tarefas da própria função. As permissões extras dão poderes de gestão.",
      },
      {
        t: "passos",
        itens: [
          "Abra Configurações e entre em Cargos.",
          "Para criar, digite o Nome do cargo (por exemplo, Coordenador de conteúdo) e marque as permissões.",
          "Salve. O cargo já pode ser usado nos convites.",
          "Para mudar um cargo existente, ajuste as caixas e salve. A mudança vale para todos que têm esse cargo.",
        ],
      },
      { t: "titulo", texto: "Permissões disponíveis" },
      {
        t: "lista",
        itens: PERMISSOES.map((p) => ROTULOS_PERMISSAO[p]),
      },
      {
        t: "aviso",
        texto:
          "O que o contato do cliente pode fazer no portal (pedir, comentar, aprovar) não é definido no cargo. Isso é marcado no convite e na aba Acesso ao portal do cliente.",
      },
    ],
    veja: ["convidar-pessoas", "acesso-ao-portal"],
  },
  {
    slug: "servicos-e-formatos",
    titulo: "Serviços, formatos e etapas",
    resumo:
      "Monte o catálogo da agência: serviços, formatos e a sequência de tarefas de cada formato.",
    categoria: "configuracoes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar configurações da agência",
    minutos: 5,
    blocos: [
      {
        t: "p",
        texto:
          "Esta é a parte que ensina o sistema como a sua agência trabalha. Um serviço (por exemplo, Design) agrupa formatos (por exemplo, Post de feed). Cada formato tem as suas tarefas, com quem faz e quantos dias úteis leva. É daí que saem os prazos das peças.",
      },
      {
        t: "passos",
        itens: [
          "Abra Configurações e entre em Serviços e formatos.",
          "Para um serviço novo, escreva o Nome do serviço e use Criar serviço.",
          "Dentro do serviço, escreva o nome em Novo formato e use Adicionar formato.",
          "Abra o formato para montar as tarefas dele.",
        ],
      },
      { t: "titulo", texto: "Montando as tarefas de um formato" },
      {
        t: "p",
        texto:
          "Cada tarefa tem um Tipo (Trabalho, Aprovação interna ou Aprovação do cliente), o cargo responsável e o prazo em dias úteis. Nas tarefas de trabalho você escolhe também o que precisa ser entregue para concluir:",
      },
      {
        t: "lista",
        itens: [
          "Nenhuma (só marcar como feita).",
          "Briefing preenchido.",
          "Conteúdo escrito.",
          "Arquivo enviado.",
        ],
      },
      {
        t: "dica",
        texto:
          "Um fluxo comum para um post: Briefing, Conteúdo, Aprovação interna, Arte, Aprovação interna e Aprovação do cliente. Ajuste ao jeito da sua equipe.",
      },
      { t: "titulo", texto: "Serviços aparecem no menu sozinhos" },
      {
        t: "p",
        texto:
          "O serviço só aparece no menu lateral quando algum cliente seu tem contrato ativo com itens daquele serviço. A ordem e os ícones seguem a configuração da agência.",
      },
    ],
    veja: ["criar-contrato", "etapas-e-tarefas"],
  },
  {
    slug: "unidades",
    titulo: "Unidades",
    resumo: "Separe as frentes da agência nos filtros e relatórios.",
    categoria: "configuracoes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar configurações da agência",
    minutos: 1,
    blocos: [
      {
        t: "p",
        texto:
          "Unidades separam as frentes da agência, como Agência, Produtora e Eventos, nos filtros e relatórios. Para criar, abra Configurações, entre em Unidades, escreva o Nome da nova unidade e use Adicionar.",
      },
      {
        t: "p",
        texto:
          "Depois disso, os serviços podem ser ligados a uma unidade. O que não tem unidade fica em Sem unidade.",
      },
    ],
  },
  {
    slug: "configurar-painel",
    titulo: "Configurar o Painel",
    resumo:
      "Defina a partir de quando o sistema alerta atraso, refação, triagem parada e cliente sem responder.",
    categoria: "configuracoes",
    publico: "equipe",
    quem: "Cargo com a permissão Editar configurações da agência",
    minutos: 2,
    blocos: [
      {
        t: "p",
        texto:
          "Abra Configurações e entre em Painel. Ali ficam os limites que fazem os alertas aparecerem no Painel de todo mundo:",
      },
      {
        t: "lista",
        itens: [
          "Alertar refação a partir de: quantas rodadas de ajuste acendem o alerta.",
          "Atraso vira crítico com: quantos dias de atraso tornam a situação crítica.",
          "Triagem parada a partir de: quanto tempo um pedido pode esperar triagem.",
          "Cliente sem responder a partir de: quanto tempo sem resposta do cliente vira alerta.",
        ],
      },
      {
        t: "dica",
        texto:
          "Comece com os valores padrão e ajuste depois de duas ou três semanas, quando você já souber o ritmo da agência.",
      },
    ],
    veja: ["painel"],
  },
];
