# Grupos automáticos do Vetor Pulse

O workflow ativo Whatchdog | WhatsApp Inbound chama os endpoints do serviço
`vetor-pulse` na TrueCloud. O contrato de `/v2/group` permanece igual. A API
confere a instância, o JID e a mensagem original na Evolution antes de criar
o grupo. A primeira mensagem válida segue para `/v2/sender` e `/v2/save`.
O painel calcula o SLA antes da triagem de pedidos. A coleta é prospectiva.

## Publicação

1. Confira o histórico de migrações do Supabase. A versão 20261219030000
   reproduz o SQL de SLA encontrado na release pulse-sla. Se a estrutura já
   existir, confira a equivalência e reconcilie o histórico antes de aplicar
   as migrações pendentes. Confirme que a proposta de referência da importação
   Base44 pertence à agência interna da Vetor. Após 20261221170000, confira
   que `select public.pulse_agencia_origem()` retorna o UUID dessa agência.
   Sem origem ativa o cadastro falha e o worker não enxerga grupos.
2. Aplique a migração 20261221170000_evolution.sql apenas no banco Evolution.
3. Em uma cópia da release ativa, aplique `patch -p0 < pulse-api.patch`
   e coloque `equipe.cjs` ao lado de `pulse-api.js`. A versão original tem
   SHA-256 `3893be4b7e5f6ede02dbfeb26ef9eb5ff68c2f7bbfdcb98ce4fdb6b3ecb82371`.
   Use o arquivo privado `.env.equipe` como EnvironmentFile adicional do
   serviço. PULSE_EQUIPE recebe uma lista JSON com numero (DDI e DDD, só
   dígitos), nome e papel (cs_vetor ou operacao_vetor). O papel é atribuído
   na criação do participante. Ajustes manuais posteriores prevalecem.
4. Valide `node --test equipe.test.mjs`, reinicie o serviço e confira
   `/health`. Verifique a captura pela próxima entrega real, acompanhando
   o grupo e a primeira mensagem na visão geral. Publique a interface
   após o banco. Para interromper a captura automática, restaure a release
   anterior e reinicie o serviço. Preserve os dados e as migrações.
