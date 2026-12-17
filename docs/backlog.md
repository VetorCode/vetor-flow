# Backlog do Vetor Flow

Itens combinados com o dono para construir no futuro. Nada aqui foi iniciado.

## Prioridades atuais (definidas pelo dono em 14/12/2026)

Esta é a ordem que vale agora. Os detalhes de cada item estão nas seções abaixo.

1. **Propostas, parte 2:** serviços puxados do catálogo (com aprovação do gestor ou do dono), pacotes de
   recorrência e o visual da Base44. Liga proposta, contrato e execução.
2. **Comercial:** CRM de prospecção e leads, agendamento de reunião e ata de reunião com sugestão de
   tarefas.
3. **Automações entre áreas:** aviso de contrato a vencer e passagem automática entre áreas.
4. **Equipe:** novo perfil do colaborador, organograma e status online ou off-line.
5. **MCP do Vetor Flow e skills dos POPs:** o Claude passa a agir dentro do sistema, primeiro só lendo,
   depois escrevendo.
6. **Financeiro enxuto e plataforma:** financeiro, excluir dados da agência, localização do dispositivo
   e layout do relatório em PDF.

**Regra do dono (15/12/2026): tudo o que envolve investimento (serviço pago, chave de API com cobrança por
uso, mensalidade) fica para as últimas etapas, depois das prioridades 1 a 6.** Fica nessa fila final:

- **IA na reunião** (Recall.ai para o bot na chamada e API da Anthropic para a ata): o código já está
  pronto desde 15/12/2026 e fica desligado, sem chaves no Vercel, até esta etapa. Passo a passo em
  `docs/ia-reuniao.md`.
- **Gravar reunião presencial pelo celular** e transcrever o áudio (serviço de transcrição pago).
- **Relatórios com mLabs** e o teste do **Nano Banana** nos modelos de peça (custo por imagem).
- **Relatório por WhatsApp** e **assistente de IA** (API paga).
- **Integração com o Asaas** (cobranças), quando chegar a vez do financeiro.
- Antes de ligar qualquer um deles: levantar o custo atual, definir o limite mensal e decidir quem paga.

Sem custo, continuam na ordem normal: assinatura da agenda no Google e no Apple (link privado) e a
conexão com o Google Agenda (o app no Google Cloud é gratuito; ver nota na seção "Reuniões").

Fora da lista de prioridades, para depois: diárias etapas 3 e 4 (clima, rota, PDF da Ordem do Dia e
planejamento do dia); aprovar o POP e criar o documento final; dados e imagens (mLabs, Nano Banana 3,
pauta e transcrição); itens sem data.

## Ordem de construção por fases (definida em 13/12/2026)

Os detalhes de cada item estão nas seções abaixo.

- **Fase 1, pronto para outras agências:** termo de aceite; LGPD própria; aprovação por link sem login;
  marca branca no portal; entrar com Google; Área Admin da Plataforma.
- **Fase 2, dia a dia da produção:** Minha semana em 4 grupos; tarefas em andamento e gargalo no Painel;
  Magic Number; Planejamento mensal no cliente; alerta de entregáveis atrasados e briefing obrigatório;
  filtro por marca na Produção.
- **Fase 3, serviços e receita:** pedido Audiovisual (diária) e relatório de despesas; botão de Emergência;
  cliente com duas empresas; auditoria de último acesso; limite mensal por cliente.
- **Propostas dentro do Flow:** etapa 1 feita; o que falta está na seção
  "Propostas" abaixo.
- **Fase 4, dados, imagens e reuniões:** CRM de prospecção e leads; ata de reunião com sugestão de
  tarefas; aviso de contrato a vencer; passagem automática entre áreas (seção "CRM, avisos e passagem
  entre áreas"); relatórios com mLabs; teste do Nano Banana 3 e modelos de campos
  fixos; agendamento de reunião; pauta e transcrição; MCP do Vetor Flow e skills dos POPs (seção
  "MCP do Vetor Flow" abaixo).
- **Fase 5, financeiro e plataforma:** financeiro enxuto; excluir dados da agência; localização do
  dispositivo; teste para produtoras; layout do relatório em PDF.
- **POPs de todos os processos:** a combinar a posição; ver a seção "POPs" abaixo.
- **Sem data:** relatório por WhatsApp, assistente de IA, entrar com Apple, prints e vídeos na Central de Ajuda.

## Pedidos do dono (10/12/2026)

- [x] Auditoria por usuário (feito em 13/12/2026): dono e gestor veem o último acesso de cada pessoa em
      Configurações > Membros.
- [ ] Localização do dispositivo: tentar o GPS primeiro e, se não conseguir, usar o IP. Definir antes o
      aviso e o consentimento do usuário (LGPD) e para que a localização será usada.
- [x] Cliente com duas empresas (feito em 13/12/2026): quem tem acesso a 2 empresas troca entre elas
      abaixo da logo; início, pedido e relatório seguem a empresa escolhida.
- [x] (feito em 13/12/2026, menu Diárias e portal) Novo tipo de pedido, Audiovisual: botão para cliente ou atendimento pedir agenda de diária da equipe
      de filmagem. Usa diária já prevista no contrato; se não houver, permite contratar direto ou contratar
      diária adicional.
- [x] (feito em 13/12/2026, Diárias > Relatório de despesas, com CSV) Relatório de despesas das diárias (no modelo do Officina Schedules, que o dono usa hoje).
- [x] (feito em 13/12/2026) Diárias, etapa 1 de 4 (paridade com o Officina Schedules): despesas completas
      (Deslocamento e Materiais, foto da nota, painel do carro antes/depois com localização lida da foto,
      foto adicional, edição) e relatório para imprimir ou salvar em PDF. Diária só para cliente com
      Audiovisual no contrato.
- [x] (feito em 14/12/2026) Diárias, etapa 2: equipe, checklist (com modelo padrão), B-roll e roteiro por
      diária, na tela de cada diária (Diárias > Preparar diária).
- [ ] Diárias, etapa 3: clima (previsão), rota e PDF da Ordem do Dia.
- [ ] Diárias, etapa 4: planejamento do dia (horários, local, ordem do dia, duplicar diária).
      Só a ideia do relatório; o app antigo não deve ser lido.
- [x] (feito em 13/12/2026; cobrança e valor definidos no contrato do cliente; avisos no sistema e por
      e-mail, WhatsApp fica para depois) Botão de Emergência para o cliente: solicitação de ultra urgência e importância, para gestão de
      crise. - Quem é avisado: Atendimento, dono da agência e gestores. - Uso raro, só para casos extremos. Pensar em custo adicional (taxa de urgência) e em uma
      confirmação com aviso claro antes de enviar, para o cliente não usar no dia a dia. - Ainda a definir: canais de aviso (notificação, e-mail, WhatsApp) e o que muda na fila de produção.
- [ ] Excluir dados, conta e usuários da agência. Se houver mais de um dono, todos precisam confirmar,
      no sistema e por e-mail. Definir antes: o que é apagado de fato e o que só é desativado, prazo para
      desistir (por exemplo, alguns dias antes da exclusão definitiva), exportação dos dados antes de
      apagar e como isso se liga à LGPD (direito de exclusão do titular).
- [ ] Termo de aceite das diretrizes do sistema, exibido no primeiro acesso de cada usuário. Guardar
      quem aceitou, qual versão do termo e quando, e pedir novo aceite quando o termo mudar.
- [ ] Nossa LGPD, de acordo com as leis brasileiras: política de privacidade, termos de uso, base legal de
      cada tratamento de dados, direitos do titular (acesso, correção, exclusão), contato do encarregado e
      registro de consentimento. Revisar com advogado antes de publicar. Liga com a localização do
      dispositivo e com a auditoria de acessos, que tratam dados pessoais.

## Ideias do Flow Tasks (flowtasks.com.br), avaliadas em 10/12/2026

Concorrente direto, voltado para social media. Ordem sugerida:

1. [ ] Aprovação por link, sem login: o cliente aprova pelo celular, vendo o post como ficará no feed, e
       pede alteração por card.
2. [ ] Marca branca no portal e no app de aprovação do cliente: logo e cores da agência, "Vetor Flow" só
       nos bastidores.
3. [x] "Magic Number": quantidade de posts aprovados pelo cliente no mês, em destaque no Painel e no relatório.
4. [x] Minha semana (Meu Dia) em quatro grupos: alterações pedidas pelo cliente (no topo), atrasadas, de
       hoje e no prazo.
5. [x] Gargalo da produção no Painel: onde as demandas estão paradas e a carga de cada pessoa (junto com
       "tarefas em andamento e onde estão").
6. [x] Sessão própria de Planejamento mensal (pronta em /planejamento; a versão com IA fica para depois), dentro do cliente: já existe algo no cliente, a ideia é
       otimizar e criar uma sessão específica. Lista de clientes do mês com o que falta planejar, o que
       está em rascunho e o que já foi publicado. Versão com IA (ler reuniões, documentos e histórico do
       cliente) fica para depois.

Fora por enquanto: publicação automática em Instagram, Facebook e LinkedIn (exige aprovação de app nas
plataformas e manutenção cara; só se os clientes pedirem), métricas e tráfego pago próprios (o mLabs cobre)
e revisor de arte por IA. Ata de reunião por IA já está na seção Reuniões.

## Reuniões (pedido em 10/12/2026)

- [x] Agendamento de reunião: pontual e recorrente (semanal, mensal), com cliente, participantes, data,
      hora e link da chamada. Avisos no Painel e na agenda de quem participa. (Reforçado em 14/12/2026:
      vale para reunião comercial, com lead ou prospect, e para reunião com cliente.)
- [x] Ata de reunião (pedido em 14/12/2026): registrar decisões e pendências na própria reunião, guardar
      na ficha do cliente e sugerir tarefas com responsável e prazo a partir da ata; o responsável
      aprova antes de virar pedido ou tarefa (mesmo fluxo da transcrição abaixo).
- [~] Pauta e transcrição da reunião, com sugestão de tarefas a partir do que foi dito (o responsável
  aprova antes de virar pedido ou tarefa). Decidir antes: construir dentro do sistema ou usar parceiro
  por API (ferramenta de transcrição que já grava reunião). Levantar custo, idioma (português) e LGPD:
  gravar e transcrever exige aviso e consentimento dos participantes. Feito em 15/12/2026, mas
  desligado: bot Recall.ai na chamada + ata pela API da Anthropic (`docs/ia-reuniao.md`). Por envolver
  investimento, só será ligado nas últimas etapas (regra do dono, 15/12/2026). Falta: gravação
  presencial pelo celular.
- [ ] Agenda do Google e do Apple (pedido em 15/12/2026), sem custo: 1. Link privado de assinatura
      (iCal) por pessoa, com as reuniões em que participa; é só de ida e o Google demora a atualizar. 2. Conexão com o Google Agenda nos dois sentidos (app no Google Cloud; se o e-mail da Vetor for
      Google Workspace, o app pode ser interno e dispensa a verificação do Google), com os compromissos
      do Google aparecendo no Flow como "ocupado". O iCloud não tem conexão para apps: quem usa Apple
      recebe pelo link ou pela conta Google no Calendário da Apple.

## CRM, avisos e passagem entre áreas (pedido em 14/12/2026)

Ligam os POPs ao sistema (ver seção "POPs"): hoje o Flow começa na proposta e não cobre o que vem antes
nem o que acontece sozinho entre uma área e outra.

- [x] Prospecção e leads (CRM): cadastro de lead com origem, responsável e etapa do funil (prospecção,
      qualificação, reunião de diagnóstico, proposta, ganho ou perdido), motivo de perda, histórico de
      contatos e próxima ação com data. A proposta nasce do lead, e o lead ganho vira cliente.
- [x] (feito em 15/12/2026; sem botão de renovar: o aviso abre os contratos do cliente) Aviso automático de contrato a vencer: avisos no Painel e por e-mail ao responsável pelo contrato
      e ao comercial, em 90, 75, 60 e 30 dias antes do fim da vigência (prazos propostos no POP 8, a
      confirmar), com atalho para renovar.
- [x] Passagem automática entre áreas (POP aprovado em 15/12/2026): contrato criado pela proposta aprovada
      abre "revisar o contrato" para a administração (2 dias úteis); contrato ativado abre o kickoff e a
      ficha para o atendimento (5 dias úteis); kickoff feito abre a validação da ficha (3 dias úteis);
      ficha validada abre "receber a conta" para a operação (1 dia útil). Renovação não repete o kickoff.
      Tela /passagens e aviso no sino. Os avisos de contrato a vencer agora dizem o passo de cada marco.
      Contrato de projeto (pagamento único) não tem kickoff nem aviso de renovação: ativado, vai direto
      para a operação com o briefing da proposta; reunião de briefing só se o briefing não bastar.
      Fica para depois: passagens de peça aprovada e entrega feita; aviso "oferecer continuidade" no fim
      do projeto.
- [ ] Kickoff (pedido em 16/12/2026): o dono começou a pedir um acréscimo ao kickoff, mas a mensagem veio
      cortada ("No Kickoff colocar"). Perguntar o que entra antes de construir.
- [ ] Confirmação de recebimento do pedido (pedido em 16/12/2026): quando o cliente solicitar algo novo no
      portal, abrir um pop-up de confirmação de que a demanda foi recebida, com o que acontece agora (quem
      vai triar e o prazo de confirmação do POP: até 4 horas úteis).
- [ ] Sugerir tarefas na triagem (pedido em 16/12/2026): ao triar um pedido, o Flow sugere as peças e
      tarefas (etapas, responsável e prazo) a partir do serviço do catálogo e do histórico, e quem tria
      aceita, edita ou recusa cada sugestão.
- [x] Painel do cliente (pedido em 16/12/2026): resumo com peças para aprovar, em ajuste, pedidos em andamento,
      publicações dos próximos 7 dias e aprovadas no mês, mais pedidos recentes e próximas publicações.
      Fica para depois: franquia do contrato usada, nota de satisfação e metas do cliente.
- [x] Prazo sugerido x prazo oficial do pedido (pedido em 16/12/2026): o prazo que o cliente coloca é só
      sugestão; o atendimento confirma ou defende outra data com justificativa, o cliente é avisado e vê
      o motivo. O prazo oficial só muda por essa tela (não mais pelo formulário de edição).
- [x] Cliente anexa arquivos de referência ao pedido (pedido em 16/12/2026): no formulário de novo pedido, até
      10 arquivos de 50 MB, enviados logo depois de criar o pedido. Só o autor, enquanto o pedido está em
      triagem; a equipe vê os arquivos nas referências do pedido. Fica para depois: anexar mais arquivos
      depois da triagem.
- [x] Cliente edita o próprio pedido (pedido em 16/12/2026): tela do pedido no portal (`/portal/pedidos/[id]`),
      com título, briefing, objetivo e prazo sugerido editáveis só enquanto o pedido está em triagem; quem faz a
      triagem é avisado. O prazo não muda depois que o atendimento responde. Fica para depois: trocar ou
      remover links e arquivos já anexados (o cliente ainda não vê as referências do pedido).
- [x] Tarefas nasciam atrasadas (16/12/2026): quando a entrega está perto, o prazo calculado para trás deixava
      Briefing, Conteúdo e outras em datas que já passaram. Agora vencem no máximo hoje. As tarefas abertas
      que já nasceram assim foram corrigidas. Se o prazo de entrega for apertado demais para o fluxo, a
      triagem ainda precisa avisar o atendimento (fica como melhoria).
- [x] Aprovação do planejamento pelo cliente (16/12/2026): a equipe envia o plano (anual, semestral ou mensal) com
      "Enviar para aprovação do cliente"; o cliente que pode aprovar vê o plano e os temas em Planejamento (portal),
      aprova ou pede ajustes com comentário; a equipe é avisada. Plano enviado ou aprovado fica travado; "Reabrir
      para editar" tira o plano da vista do cliente. Fica para depois: aviso por e-mail e peças só liberadas depois
      do plano aprovado.
- [x] Marcar o cliente e anexar arquivos nos comentários (16/12/2026): nas etapas Briefing e Aprovação do cliente,
      @ também lista os contatos do cliente (com permissão de comentar). O cliente marcado vê só aquela conversa
      (portal, "Menção" abre /portal/conversas/<peça>) e responde; a equipe que o marcou e o dono da etapa
      recebem aviso. Comentários aceitam até 10 arquivos de 50 MB (equipe e cliente). Fica para depois: aviso por
      e-mail ao cliente marcado e comentário do cliente em outras etapas.
- [x] Menções nos comentários da tarefa (16/12/2026): digitar @ lista a equipe do cliente; quem é marcado recebe
      aviso do tipo "Menção" que abre a tarefa. Fica para depois: aviso por e-mail das menções e menção nos
      comentários em cima da arte.
- [x] Velocidade (16/12/2026): consultas do menu e da sessão em paralelo, tela de carregamento imediata ao trocar
      de página e botões de envio com indicador de "carregando".
- [x] Modo claro e escuro (16/12/2026): botão deslizante embaixo do Ajuda (e em Mais, no celular). Primeira visita segue o aparelho; depois vale a escolha guardada neste navegador. Revisar telas com cor fixa conforme os prints.

## Perfil do colaborador e organograma (pedido em 14/12/2026)

Referência: o cartão de perfil do Teams (foto grande, nome, status, atalhos e abas como Atividade e
Organograma, com "Sem gerente" / "Selecione o gerente").

- [x] (feito em 17/12/2026, menu Equipe) Novo formato de visualizar o perfil do colaborador: cartão com foto, nome, cargo, status
      (online, off-line), atalhos de contato e abas (por exemplo Atividade, Organograma, Clientes e
      tarefas), no lugar da ficha atual.
- [x] (feito em 17/12/2026: só a equipe vê; cada pessoa pode aparecer como off-line) Status online ou off-line (pedido em 14/12/2026): mostrar se cada pessoa da equipe está online ou
      off-line, no perfil e nas listas de equipe. O sistema já guarda o último acesso de cada pessoa;
      falta registrar a presença em tempo real (online enquanto o sistema está aberto, off-line depois
      de alguns minutos sem uso). Decidir antes: se o cliente do portal vê o status da equipe e se cada
      pessoa pode esconder o próprio status.
- [x] (feito em 17/12/2026, Equipe > Organograma; gestor escolhido no perfil por dono e gestão) Organograma da agência: cada pessoa da equipe passa a ter um gestor direto (campo opcional);
      a tela mostra a árvore completa da agência e, no perfil, a linha hierárquica da pessoa. Quem pode
      mudar o gestor: dono e gestor. Os cargos e permissões existentes não mudam por causa disso.

## Login social (pedido em 10/12/2026)

- [ ] Entrar com Google nas telas de login e de cadastro, mantendo o link por e-mail. Gratuito. O dono cria a
      credencial no Google Cloud e cola as duas informações no Supabase (Authentication > Sign In / Providers),
      nunca no código nem no chat. Testar antes: convite com o mesmo e-mail do Google cai na agência certa,
      sem conta duplicada.
- [ ] Entrar com Apple (iCloud): só se algum cliente pedir ou se houver app na App Store. Exige conta Apple
      Developer (cerca de US$ 99 por ano) e configuração mais longa.

## Pedidos do dono (09/12/2026)

- [ ] Melhorar o layout dos relatórios em PDF, principalmente a capa.
- [ ] Listar as tarefas em andamento e onde cada uma está (etapa e responsável).
- [ ] Construir a Área Admin da Plataforma (gestão dos tenants): lista de agências, status e suspensão,
      acesso restrito a administradores da plataforma, com testes de acesso em `tests/db/`.
- [ ] Testar se a plataforma serve para produtoras.

## Criação de imagens e relatórios com dados externos

- [ ] Nano Banana (modelos de imagem do Google) dentro do Vetor Flow, com modelos de peça de campos fixos.
      Ordem sugerida: 1. Botão "Gerar imagem" na peça ou no pedido, montando o contexto sozinho: briefing, formato,
      cores e logos do Kit de Marca, tom de voz. Registrar prompt, modelo, quem gerou e custo. 2. Limite mensal por agência e decisão de quem paga (chave da própria agência ou repasse). 3. Modelos de peça com campos fixos (feed, story, capa): posição de logo, título, texto e formas
      definida; quem usa preenche os campos, a marca entra pelo Kit de Marca, sai em PNG ou JPG como
      versão da peça. 4. Só depois avaliar editor livre estilo Canva e importação de PSD simples (AI é pouco confiável;
      preferir SVG ou PNG por camadas).
      Cuidados: chave só em variável de ambiente e chamada no servidor; marcar imagem como gerada por IA;
      avisar no termo de aceite e na LGPD que o briefing vai para o Google; conferir versão e preço atuais
      do modelo antes de contratar. Antes de construir, perguntar ao time de design quais peças refazem toda semana.
- [ ] Teste do Nano Banana 3 (lançado em 08/12/2026), antes dos modelos de peça. Ele devolve SVG em camadas
      com texto editável, camadas nomeadas e imagens embutidas, mais uma prévia em PNG; também separa uma
      imagem em camadas, gera PNG com transparência, trava cores por código HEX e amplia até 8K. Preço de
      1K igual ao do Nano Banana 2.1 (cerca de US$ 0,0336), a conferir na página do Google.
      Limite conhecido: as camadas de imagem do SVG são imagens embutidas, não vetores; só o texto e os
      grupos são editáveis. Logo e ícone em vetor de verdade pedem um passo à parte (converter em vetor ou
      redesenhar).
      Teste barato com um cliente real: um post, um cartaz de impressão e um ícone. Conferir: 1. A fonte do texto se mantém, ou só vai o nome dela? 2. O SVG abre bem no Illustrator, Figma e Canva? 3. A qualidade serve para a gráfica? (SVG é RGB; CMYK, sangria e marcas de corte precisam de
      conversão e devem ser confirmados com a gráfica.) 4. O ícone sai vetorial de verdade?
      Se passar, usar o SVG em camadas como base dos modelos de campos fixos: gerar fundo e texto com o
      contexto do briefing e do Kit de Marca, trocar texto e logo pelos campos, exportar em PNG, PDF ou SVG
      como versão da peça.
- [ ] Relatórios com dados do mLabs (redes sociais). O mLabs informou que existe API e servidor MCP, com
      leitura por cliente e por marca (listagem de clientes e perfis, relatórios e métricas, consolidado
      de grupos e franquias). Ordem sugerida: 1. Validar: criar token só de leitura em Conta > API / MCP Server e testar com um cliente real.
      O token nunca vai para o chat nem para o código; fica como variável de ambiente e, depois,
      guardado com segurança por agência. 2. Ligar cada cliente do Vetor Flow a um cliente do mLabs. 3. Seção de redes sociais no relatório mensal: engajamento, alcance e melhores posts. 4. Perguntar ao mLabs se a API traz dados de concorrentes e de tráfego pago (Meta Ads e Google Ads).
      Alternativa a comparar: Reportei Connect (API de relatórios), caso o mLabs não entregue o necessário.

## Módulo financeiro enxuto (ligado à produção)

Decisão: não fazer um financeiro completo (nota fiscal, conciliação, caixa, impostos). O valor está em
cruzar contrato, entrega e dinheiro. Antes de construir, perguntar a 2 ou 3 agências como cobram hoje.

Ordem sugerida:

1. [ ] Recebíveis por contrato: parcelas, vencimento e status (pago, a vencer, atrasado), lançados à mão
       ou importados. Cargo Financeiro aponta atrasos.
2. [ ] Alerta de cliente em atraso nos pedidos e no Painel.
3. [ ] Pedido de bloqueio: o Financeiro solicita, o gestor ou dono decide. Bloqueio gradual: aviso,
       pausa de novos pedidos, bloqueio total.
4. [ ] Integração com o Asaas, só leitura no começo (cobranças e status de pagamento). Chave de cada
       agência guardada com segurança, nunca no código. Gerar boleto ou Pix pelo sistema fica para depois.
5. [ ] Bloqueio automático por atraso, só depois de a versão manual provar que funciona.

## Propostas dentro do Flow (pedido em 13/12/2026)

Trazer para o Flow o sistema de propostas que hoje roda na Base44 ("Vetor Digital Propostas"). O dono liberou
a leitura desse app (só leitura, nada foi alterado lá) e disse que proposta aprovada já pode virar cliente.

Etapa 1 (feita): proposta com serviços (etapa, prazo, valor, recorrência mensal ou pagamento único, o que
inclui, ligação opcional ao catálogo), condições de pagamento, status (rascunho, aguardando, enviada, em
alteração, aprovada, recusada), link público `/p/<endereço>` só de leitura, imprimir ou salvar em PDF,
duplicar para outra empresa, resumo comercial (em aberto, aprovadas, taxa de aprovação), filtros e alerta de
"dias sem alterações". Aprovar cria o cliente (se era prospecto) e um contrato em rascunho com os serviços
ligados ao catálogo como franquia.

- [ ] Formato "planos" fixos (Vetor Base e Vetor Tração) com diagnóstico do Instagram e modelo de parceria
      (fee, comissão, mínimo de tráfego).
- [ ] Referências no fim da apresentação (imagens e vídeos) e frase final personalizada.
- [ ] Texto e layout dos serviços com ajuda de IA (deixado para o segundo momento da IA).
- [ ] Tipos de serviço editáveis (cor e nome), como na Base44.
- [ ] PDF gerado com a marca da agência (hoje é impressão do navegador).
- [ ] Botão de aceite pelo cliente na página pública (na Base44 não existe: o dono muda o status).
- [x] Serviços da proposta puxados do catálogo (pedido em 14/12/2026): nome, descrição, "o que inclui" e
      valor vêm de um serviço cadastrado; o comercial pode cadastrar um serviço novo na hora da proposta,
      que fica "pendente" até o gestor ou o dono confirmar. O item da proposta guarda o vínculo com o
      serviço, para ligar proposta, contrato e o que precisa ser executado.
- [~] Visual da proposta igual ao da Base44 (etapa 1 feita: link escuro com capa, seções, cartões e investimento em destaque, botão PDF; falta escolher a diagramação de cada serviço e a capa com imagem) (pedido em 14/12/2026): link bonito e impactante, com
  diagramação e layout dos textos controlados pela agência (capa, seções, ordem, destaque).
  Avaliar blocos reordenáveis por proposta e um modelo visual padrão por agência.
- [x] Serviços pré-cadastrados e pacotes de recorrência: escolher da lista de serviços e formatos da agência,
      ou aplicar um pacote pronto (itens, valores e periodicidade mensal já preenchidos), em vez de
      digitar item por item.
- [ ] Migração: levar só as propostas ainda abertas. A Base44 continua no ar até o Flow fazer tudo o que
      o dono usa hoje.

## POPs: processos operacionais padrão de toda a agência (pedido em 13/12/2026)

Construir no Flow todos os processos da agência como POP (Procedimento Operacional Padrão), na ordem em que o
trabalho passa de área em área. Exemplo de cadeia dado pelo dono:
Lead > Comercial > ADM/Financeiro > Atendimento > Operação > etc.

Para cada processo, o POP diz: objetivo, quem é o responsável, o que dispara o processo, passo a passo,
o que precisa estar pronto para passar para a área seguinte, prazos (SLA), e qual tela do Flow executa
cada passo. Ainda a definir com o dono: onde cada POP "mora" (Central de Ajuda, uma tela própria de
Processos ou dentro de cada módulo) e se ele só orienta ou também comanda o sistema (por exemplo, uma tarefa
que nasce sozinha quando o processo muda de área).

- [ ] Mapear a cadeia completa com o dono, área por área, e a passagem entre elas (o que sai de uma área
      e entra na próxima). Levantar também os processos paralelos (emergência, diária, aprovação de peça,
      reajuste de contrato, encerramento de cliente).
- [ ] Lead e Comercial: captação do lead, qualificação, reunião de diagnóstico, proposta (já existe no
      Flow), aprovação. A proposta aprovada já cria cliente e contrato em rascunho.
- [ ] ADM e Financeiro: revisão e ativação do contrato, cobrança, reajustes, inadimplência
      (depende do módulo financeiro enxuto).
- [ ] Atendimento: onboarding do cliente, briefing, ficha do cliente, ritos de acompanhamento, relatório.
- [ ] Operação: triagem do pedido, produção, revisão, aprovação do cliente, entrega, diárias de filmagem.
- [ ] Demais áreas (tráfego, social media, design, vídeo) e rotinas de apoio, conforme o mapeamento.
- [x] Aprovar o POP da Vetor Digital (pedido em 14/12/2026): o dono revisa o rascunho "POP Vetor Digital:
      da prospecção à renovação", marca as decisões pendentes ([proposto] e [CONFIRMAR]) e aprova. Depois,
      criar o documento final personalizado do POP, com a identidade da Vetor Digital (capa, layout e
      marca), pronto para entregar à equipe e para virar o POP padrão de outras agências.
- [ ] Modelo único de POP (campos acima), com responsável, versão e data da última revisão.
- [ ] Ligar o POP ao sistema: cada passo aponta para a tela certa; avaliar tarefas e avisos automáticos na
      passagem entre áreas.
- [ ] Treinamento: o POP novo aparece para quem entra na área (relacionar com o tour guiado e a Central
      de Ajuda).
- [ ] Os POPs padrão vão para toda agência nova, que pode adaptá-los (relacionar com o cadastro inicial
      de dados para agência nova).

## MCP do Vetor Flow e skills dos POPs (pedido em 13/12/2026)

Objetivo: o Claude passar a agir dentro do Flow, com o login e as permissões de cada pessoa, seguindo os
POPs da agência. Duas peças: um servidor MCP no Flow (a ponte) e skills do Claude (o jeito de trabalhar).
Hoje não existe nada disso no código. O MCP do mLabs (seção acima) é outra coisa: é de terceiros.

- [ ] Etapa A, só leitura: servidor MCP em `/mcp` no próprio Flow, com entrada por login (OAuth, o mesmo
      login do sistema) e as regras de acesso do banco valendo (RLS: cada pessoa só vê o que já vê no Flow).
      Ferramentas: listar clientes, pedidos, tarefas e propostas; ficha do cliente; painel.
      Antes de construir, ler a documentação de MCP e de rotas do Next em `node_modules/next/dist/docs/`.
- [ ] Skill de teste: "status semanal do cliente" a partir das tarefas reais (usa a skill de atendimento
      que já existe).
- [ ] Etapa B, escrita, uma ferramenta por vez: criar pedido ou tarefa, criar e duplicar proposta como
      rascunho, registrar ata e atualizar a ficha do cliente.
- [ ] Skills dos POPs: cada POP aprovado vira uma skill que executa os passos no Flow (kickoff, relatório
      mensal, renovação etc.). Depende dos POPs aprovados.
- Regras desde o início: enviar ao cliente, aprovar e excluir continuam sendo ação humana; toda ação
  grava o nome de quem pediu no histórico; nenhuma chave ou senha no chat, no código ou nas skills.

- [ ] Área MCP (pedido em 16/12/2026): uma área dentro do Flow (em Configurações) para gerenciar o MCP:
      endereço do servidor, como conectar no Claude, quais pessoas têm acesso, quais ferramentas estão
      ligadas (leitura ou escrita) e o histórico de uso (quem pediu o quê e quando). Vem junto da etapa A.
- [ ] LLM.TXT de cada tela (pedido em 16/12/2026): para cada tela do sistema, um arquivo `llm.txt` curto
      que diz ao Claude o que a tela mostra, quais dados e ações existem, quem pode usá-la e qual POP ela
      cumpre. Serve de mapa para o MCP e para as skills dos POPs. Manter atualizado a cada mudança de tela
      (checagem no CI para tela nova sem arquivo).

## Já conversados, ainda sem data

- Envio do relatório por WhatsApp (precisa de provedor).
- [ ] Assistente de IA no canto inferior (pedido em 16/12/2026): um chat flutuante, no canto inferior da
      tela, em todo o sistema (equipe e portal do cliente). Responde dúvidas de uso, explica a tela aberta
      (usando o llm.txt da tela) e, no futuro, executa ações pelo MCP com as permissões de quem pediu.
      Usa API paga (Anthropic), então entra nas últimas etapas, pela regra de investimento de 15/12.
      Para o cliente, só responde sobre os próprios pedidos, sem expor dado interno da agência.
- Limite mensal por cliente ("rampa"). Falta definir o que é: confirmar com o dono antes de construir.
- [x] Alerta no Painel para entregáveis atrasados: já coberto pelos avisos de "Atenção agora" e pelas marcas de atraso em "Tarefas em andamento" e "Onde a produção está parada".
- Cadastro inicial de dados para agência nova.
- Tela de configuração do ícone e da cor dos serviços.
- Briefing obrigatório. Falta definir o que é: confirmar com o dono antes de construir.
- [x] Filtro por marca na Produção (aparece quando o cliente tem marcas).
- Prints e vídeos na Central de Ajuda.

- [ ] Prévia "como postado": o cliente aprova a postagem vendo uma simulação do feed (Instagram etc., só visual, sem
      publicar nada), com a arte, a legenda e o perfil dele, no portal e no link de aprovação. (pedido de 17/12/2026)
- [x] Vários arquivos por versão (carrossel): subir de uma vez, ordenar, cliente comenta em cada arquivo (17/12).
