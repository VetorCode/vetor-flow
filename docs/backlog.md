# Backlog do Vetor Flow

Itens combinados com o dono para construir no futuro. Nada aqui foi iniciado.

## Pedidos do dono (10/12/2026)

- [ ] Auditoria por usuário: dono e gestor veem quando cada pessoa da equipe e cada cliente entrou no
      sistema pela última vez.
- [ ] Localização do dispositivo: tentar o GPS primeiro e, se não conseguir, usar o IP. Definir antes o
      aviso e o consentimento do usuário (LGPD) e para que a localização será usada.
- [ ] Cliente com duas empresas: um usuário cliente pode ter 2 empresas cadastradas e trocar entre elas.
      A opção de troca aparece para o cliente abaixo da logo do Vetor Flow.
- [ ] Novo tipo de pedido, Audiovisual: botão para cliente ou atendimento pedir agenda de diária da equipe
      de filmagem. Usa diária já prevista no contrato; se não houver, permite contratar direto ou contratar
      diária adicional.
- [ ] Relatório de despesas das diárias (no modelo do Officina Schedules, que o dono usa hoje).
      Só a ideia do relatório; o app antigo não deve ser lido.
- [ ] Botão de Emergência para o cliente: solicitação de ultra urgência e importância, para gestão de
      crise.
      - Quem é avisado: Atendimento, dono da agência e gestores.
      - Uso raro, só para casos extremos. Pensar em custo adicional (taxa de urgência) e em uma
        confirmação com aviso claro antes de enviar, para o cliente não usar no dia a dia.
      - Ainda a definir: canais de aviso (notificação, e-mail, WhatsApp) e o que muda na fila de produção.
- [ ] Termo de aceite das diretrizes do sistema, exibido no primeiro acesso de cada usuário. Guardar
      quem aceitou, qual versão do termo e quando, e pedir novo aceite quando o termo mudar.
- [ ] Nossa LGPD, de acordo com as leis brasileiras: política de privacidade, termos de uso, base legal de
      cada tratamento de dados, direitos do titular (acesso, correção, exclusão), contato do encarregado e
      registro de consentimento. Revisar com advogado antes de publicar. Liga com a localização do
      dispositivo e com a auditoria de acessos, que tratam dados pessoais.

## Pedidos do dono (09/12/2026)

- [ ] Melhorar o layout dos relatórios em PDF, principalmente a capa.
- [ ] Listar as tarefas em andamento e onde cada uma está (etapa e responsável).
- [ ] Construir a Área Admin da Plataforma (gestão dos tenants): lista de agências, status e suspensão,
      acesso restrito a administradores da plataforma, com testes de acesso em `tests/db/`.
- [ ] Testar se a plataforma serve para produtoras.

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

## Já conversados, ainda sem data

- Envio do relatório por WhatsApp (precisa de provedor).
- Assistente de IA (deixado para um segundo momento).
- Limite mensal por cliente ("rampa").
- Alerta no Painel para entregáveis atrasados.
- Cadastro inicial de dados para agência nova.
- Tela de configuração do ícone e da cor dos serviços.
- Briefing obrigatório.
- Filtro por marca na Produção.
- Prints e vídeos na Central de Ajuda.
