# Backlog do Vetor Flow

Itens combinados com o dono para construir no futuro. Nada aqui foi iniciado.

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
