<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Regras do projeto Vetor Flow

- Idioma: interface, nomes de tabelas, colunas e funções do banco em português, sem acento, tabelas no plural.
  Código TypeScript em português onde for nome de domínio (pedido, peça, agência).
- Banco só muda por migração versionada em `supabase/migrations`. Nunca altere o banco à mão.
- Toda tabela de negócio: `id uuid`, `agencia_id not null`, `criado_em`, `atualizado_em`, `criado_por`, `excluido_em`,
  RLS ligado, `revoke all ... from anon, authenticated` e grants explícitos (por coluna quando houver dado sensível).
  Referências internas usam FK composta `(agencia_id, x_id)`.
- Políticas usam as funções de `app` envolvidas em `(select ...)`: `app.agencia_ativa()`, `app.sou_equipe()`,
  `app.posso('chave')`. Sem política de DELETE: exclusão é lógica.
- Toda regra de acesso nova ganha teste em `tests/db/`. `npm run test:db` precisa passar.
- Nenhuma chave, senha ou token no código, nos testes ou nos commits. Só variáveis de ambiente.
- Com Cache Components ligado, leitura de sessão/cookies fica atrás de `<Suspense>`.
- Git: a pedido do dono, as mudanças vão direto para o `main` (sem pull request). Só envie depois de
  lint, tipos, testes e build passarem: cada push no `main` publica em produção na Vercel.
