# IA na reunião

O bot "Vetor Flow (anotações da reunião)" entra na chamada pelo link (Meet, Zoom ou Teams), grava a
transcrição e, ao fim, o Flow gera a ata, as decisões e as pendências sugeridas. Cada pendência
continua esperando o aceite do responsável. Reunião presencial ainda não é coberta.

## Como funciona

1. Ao marcar a reunião com o link, marcar "A IA participa e faz a ata" (ou ligar na tela da reunião).
2. O Flow pede ao Recall.ai um bot para o horário da reunião (`join_at`; se faltar menos de 11 minutos, o
   bot entra na hora).
3. O Recall avisa `POST /api/recall` (assinado). Eventos tratados: `bot.in_call_recording`,
   `bot.call_ended`, `bot.fatal` e `bot.done`.
4. Em `bot.done` o Flow baixa a transcrição, pede a ata ao modelo (padrão `claude-haiku-5-5`) e grava com
   `ia_gravar_ata` (só `service_role`). Se a transcrição ainda não saiu, o endpoint responde 503 e o
   Recall tenta de novo. Na tela da reunião há "Tentar gerar a ata de novo".
5. Pendência cujo responsável não é um participante da equipe não vira tarefa: entra no texto da ata.

## Variáveis (Vercel > Settings > Environment Variables, Production)

- `RECALL_API_KEY`: chave da API do Recall.ai.
- `RECALL_REGION`: a região da conta no Recall (ex.: `us-east-1`, `us-west-2`, `eu-central-1`,
  `ap-northeast-1`). Tem de ser a mesma da chave.
- `RECALL_WEBHOOK_SECRET`: segredo `whsec_...` de verificação de webhooks do Recall.
- `ANTHROPIC_API_KEY`: chave da API da Anthropic. `ANTHROPIC_MODELO` é opcional.
- `SUPABASE_SERVICE_ROLE_KEY` (já usada pelos avisos por e-mail).

## No Recall (recall.ai)

- Dashboard > Developers > API Keys & Secrets: criar a chave da API e o segredo de verificação.
- Dashboard > Webhooks: endpoint `https://flow.vetordigital.com.br/api/recall`, eventos do bot
  (`bot.*`).

## Aviso

Todos os participantes precisam saber que a reunião é gravada (LGPD). O bot aparece na lista da chamada.
