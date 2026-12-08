# Vetor Flow

Pedido, produção, aprovação e entrega num só lugar, com o cliente acompanhando pelo portal.
Em 2027 roda a operação da Vetor; depois vira SaaS para outras agências.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind 4 · shadcn/ui · Supabase (Postgres + Auth, região São Paulo) · Vercel · Vitest.

## Fase 0 (este repositório agora)

- Projeto Next.js com o visual do layout aprovado (Inter, destaque `#0E7C74`, barra lateral).
- Conexão com o Supabase via `@supabase/ssr` (sessão em cookie, renovada no `src/proxy.ts`).
- Login por e-mail e senha, criar conta, esqueci minha senha, definir senha (ícone de chave na barra lateral) e link mágico.
- Estrutura multiempresa: `agencias`, `pessoas`, `membros`, `cargos`, `unidades`, `clientes`, `contatos`,
  `acessos_cliente`, `convites` e `atividades` (registro imutável).
- Regras de acesso no banco (RLS) e 40 testes automáticos que provam essas regras.

### Como o acesso funciona

1. Cada linha de negócio tem `agencia_id`. FKs compostas (`agencia_id, x_id`) impedem ligar dados de agências diferentes.
2. Ao fazer login, o hook `custom_access_token_hook` grava a **agência ativa** no claim `agencia_id` do token.
3. As políticas RLS só liberam linhas da agência do token **e** conferem no banco, a cada consulta, se o vínculo
   continua ativo. Desativar alguém vale na hora, mesmo com token válido.
4. O **cargo** é uma lista de permissões (`pedidos.criar`, `clientes.editar`, ...). Lista em `src/lib/permissoes.ts`
   e em `app.chaves_permissao()`; um teste garante que as duas são iguais.
5. **Usuário de cliente** é um membro com cargo do tipo `cliente`: vê só os clientes ligados a ele em `acessos_cliente`,
   não vê equipe, cargos, contatos nem custos.
6. Sem DELETE pela API: exclusão é lógica (`excluido_em`). Alterações em cargos, membros, clientes, acessos e convites
   ficam em `atividades`, que nem o dono do banco consegue editar.
7. Proteções extras: ninguém altera o próprio vínculo, só o dono mexe em donos, a agência nunca fica sem dono,
   `custo_hora` não é legível pela API.

O que os testes cobrem está em `tests/db/acesso.test.ts` (isolamento entre agências, token forjado, freelancer em
duas agências, vínculo desativado, agência suspensa, permissões por cargo, usuário de cliente, colunas sensíveis,
exclusão, registro de atividade, hook do token, convites).

## Rodar no seu computador

Pré-requisitos: Node 22 e Docker (para o Supabase local).

```bash
npm install
npx supabase start          # sobe Postgres, Auth e Studio locais e aplica as migrações
cp .env.example .env.local  # cole a URL e a chave publicável que o comando acima mostrou
npm run dev                 # http://localhost:3000
```

Primeiro acesso local: no Studio (http://127.0.0.1:54323) › Authentication › Add user, crie seu usuário com senha.
Entre no app, dê nome à agência em `/comecar` e você vira o dono.

### Testes

```bash
npm test          # testes de unidade
npm run test:db   # regras de acesso no banco (precisa do Supabase local ou de um Postgres vazio)
npm run typecheck
npm run lint
```

`npm run test:db` usa `TEST_DATABASE_URL` (padrão: Supabase local). Num Postgres comum e vazio ele aplica uma
imitação mínima do Supabase (`tests/db/supabase-shim.sql`) e as migrações. Tudo roda numa transação desfeita no fim.

O GitHub Actions (`.github/workflows/ci.yml`) roda lint, tipos, testes, build e os testes de acesso no Supabase local
a cada push e pull request.

## Colocar no ar (Supabase São Paulo + Vercel)

Nenhuma chave vai para o repositório: tudo fica nas variáveis de ambiente.

**Supabase**

1. Projeto atual: **Vetor-flow** (`hihezrdbthnnhucjnqnz`, sa-east-1), com as 4 migrações da fase 0 já aplicadas.
   Antes do piloto, crie um segundo projeto para teste/homologação.
2. Migrações novas: `npx supabase login`, `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. Authentication › Hooks › **Customize Access Token**: escolha `public.custom_access_token_hook`.
4. Authentication › Sign In / Providers: deixe **Allow new users to sign up** ligado (tela Criar conta) e
   **Confirm email** ligado; senha mínima de 8 caracteres com letras e números.
5. Authentication › URL Configuration: Site URL = endereço do app; Redirect URLs = `https://<app>/auth/callback`
   (e a URL de preview da Vercel, se usar).
6. O primeiro usuário cria a conta em `/cadastro`, confirma o e-mail e cria a agência em `/comecar`.

**Vercel**

1. Importe o repositório `VetorCode/vetor-flow`.
2. Em Settings › Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e
   `NEXT_PUBLIC_SITE_URL` (um conjunto para Preview, apontando para o projeto de teste, e outro para Production).
3. Região das funções: **gru1 (São Paulo)**, para ficar perto do banco.

## Organização

```
src/app/login, auth/callback    login e volta dos links de e-mail
src/app/comecar                 criação da primeira agência
src/app/(app)                   área logada (barra lateral, Minha semana, Membros)
src/lib/supabase                clientes Supabase (servidor e proxy)
src/lib/sessao.ts               pessoa, vínculos e agência ativa (camada de acesso)
src/lib/permissoes.ts           chaves de permissão
supabase/migrations             esquema do banco (única forma de mudar o banco)
tests/db                        testes das regras de acesso
```

## Fase 1 (em andamento)

- **Configurações** (`/configuracoes`, para quem gerencia membros ou edita configurações):
  membros e convites, cargos e permissões, serviços e formatos com as tarefas de cada formato
  (quem faz, dias úteis, tipo, depois da publicação), unidades. Toda agência nasce com um conjunto
  padrão de serviços e formatos (`app.criar_padroes`).
- **Convite por link**: quem gerencia membros cria o convite e copia o link (`/convite/<id>`).
  A pessoa entra ou cria a conta com o mesmo e-mail e aceita. Funciona sem depender do envio de e-mail.

## Próximo

Envio automático de e-mails (Resend), clientes, contratos com franquia, pedidos, peças, tarefas, versões, aprovação e o portal do cliente. 2FA obrigatório para gestores.
