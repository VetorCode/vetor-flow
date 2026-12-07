-- Vetor Flow · Fase 0 · Plataforma multiempresa
--
-- Agências, pessoas, cargos, unidades e membros, com acesso por linha (RLS).
-- Regra de ouro: toda tabela de negócio tem agencia_id NOT NULL e o banco
-- recusa qualquer leitura ou escrita fora da agência ativa do token.
--
-- A agência ativa vem do claim `agencia_id` do token de login, gravado pelo
-- hook custom_access_token_hook (migração _auth). Cargo e permissões são lidos
-- do banco a cada consulta, para que desativar alguém valha na hora, mesmo com
-- token ainda válido.

create schema if not exists app;
comment on schema app is 'Funções internas do Vetor Flow (não expostas pela API).';
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------

create or replace function app.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- Chaves de permissão aceitas nos cargos. Mantenha igual a src/lib/permissoes.ts
-- (um teste compara as duas listas).
create or replace function app.chaves_permissao()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'pedidos.criar',
    'pedidos.triar',
    'pecas.mover_status',
    'tarefas.concluir_qualquer',
    'versoes.enviar_cliente',
    'clientes.editar',
    'contratos.ver',
    'contratos.editar',
    'excedente.autorizar',
    'propostas.editar',
    'faturas.ver',
    'configuracoes.editar',
    'membros.gerenciar',
    'relatorios.ver'
  ]::text[];
$$;

-- ---------------------------------------------------------------------------
-- Agências (o tenant)
-- ---------------------------------------------------------------------------

create table public.agencias (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(btrim(nome)) between 2 and 120),
  slug          text not null unique
                check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 60),
  plano         text not null default 'interno'
                check (plano in ('interno', 'teste', 'essencial', 'profissional')),
  status        text not null default 'ativa'
                check (status in ('ativa', 'suspensa', 'encerrada')),
  marca         jsonb not null default '{}'::jsonb,
  dominio       text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz
);
comment on table public.agencias is 'Cada agência é um tenant. marca = { logo, cor_destaque, ... }';

create trigger agencias_atualizado_em before update on public.agencias
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Pessoas (espelho de auth.users; uma pessoa pode estar em várias agências)
-- ---------------------------------------------------------------------------

create table public.pessoas (
  id               uuid primary key references auth.users (id) on delete cascade,
  nome             text not null default '',
  email            text not null,
  avatar_url       text,
  telefone         text,
  agencia_ativa_id uuid references public.agencias (id) on delete set null,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now()
);
create unique index pessoas_email_unico on public.pessoas (lower(email));

create trigger pessoas_atualizado_em before update on public.pessoas
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Cargos (uma camada só: o cargo é uma lista de permissões)
-- ---------------------------------------------------------------------------

create table public.cargos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  nome          text not null check (length(btrim(nome)) between 2 and 60),
  tipo          text not null check (tipo in ('equipe', 'cliente')),
  -- chave dos cargos padrão criados pelo sistema (dono, gestor...). Nula nos cargos da agência.
  chave         text check (chave ~ '^[a-z_]+$'),
  permissoes    text[] not null default '{}'
                check (permissoes <@ app.chaves_permissao()),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, nome),
  unique (agencia_id, chave),
  -- cargo de cliente não carrega permissões de equipe: o que o cliente pode
  -- fazer vem de acessos_cliente.
  constraint cargo_cliente_sem_permissoes check (tipo = 'equipe' or permissoes = '{}')
);

create trigger cargos_atualizado_em before update on public.cargos
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Unidades (Agência, Produtora, Eventos... cadastro, não código)
-- ---------------------------------------------------------------------------

create table public.unidades (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  nome          text not null check (length(btrim(nome)) between 2 and 60),
  cor           text check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, nome)
);

create trigger unidades_atualizado_em before update on public.unidades
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Membros (vínculo pessoa ↔ agência)
-- ---------------------------------------------------------------------------

create table public.membros (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  pessoa_id     uuid not null references public.pessoas (id) on delete cascade,
  cargo_id      uuid not null,
  unidade_id    uuid,
  custo_hora    numeric(10, 2) check (custo_hora >= 0),
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, pessoa_id),
  unique (agencia_id, id),
  -- FKs compostas: cargo e unidade precisam ser da MESMA agência do membro.
  foreign key (agencia_id, cargo_id) references public.cargos (agencia_id, id),
  foreign key (agencia_id, unidade_id) references public.unidades (agencia_id, id)
);
create index membros_pessoa on public.membros (pessoa_id);
comment on column public.membros.custo_hora is
  'Sensível: não é legível pela API (grant por coluna). Será exposto só por função para gestão.';

create trigger membros_atualizado_em before update on public.membros
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Funções de acesso usadas pelas políticas
-- (security definer: leem membros/cargos sem passar pelo RLS, evitando recursão)
-- ---------------------------------------------------------------------------

create or replace function app.agencia_ativa()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'agencia_id', '')::uuid;
$$;

-- Vínculo ativo da pessoa logada com a agência ativa do token.
create or replace function app.membro_atual()
returns table (membro_id uuid, cargo_id uuid, tipo text, chave text, permissoes text[])
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, c.id, c.tipo, c.chave, c.permissoes
  from public.membros m
  join public.cargos c on c.id = m.cargo_id
  join public.agencias a on a.id = m.agencia_id
  where m.pessoa_id = auth.uid()
    and m.agencia_id = app.agencia_ativa()
    and m.ativo
    and m.excluido_em is null
    and a.status = 'ativa'
    and a.excluido_em is null;
$$;

create or replace function app.sou_membro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from app.membro_atual());
$$;

create or replace function app.sou_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from app.membro_atual() where tipo = 'equipe');
$$;

create or replace function app.sou_dono()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from app.membro_atual() where chave = 'dono');
$$;

create or replace function app.posso(p_chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from app.membro_atual()
    where tipo = 'equipe' and p_chave = any (permissoes)
  );
$$;

-- Todas as agências em que a pessoa tem vínculo ativo (para o seletor de agência).
create or replace function app.minhas_agencias()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.agencia_id
  from public.membros m
  join public.agencias a on a.id = m.agencia_id
  where m.pessoa_id = auth.uid()
    and m.ativo and m.excluido_em is null
    and a.excluido_em is null;
$$;

-- Pessoas que a equipe da agência ativa pode ver (cliente vê só a si mesmo).
create or replace function app.pessoas_visiveis()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.pessoa_id
  from public.membros m
  where m.agencia_id = app.agencia_ativa()
    and app.sou_equipe();
$$;

revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Proteções de membros e cargos
-- ---------------------------------------------------------------------------

-- Cargo "dono": permissões, tipo e chave não mudam. Ninguém troca o tipo de um cargo.
create or replace function app.protege_cargos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tipo is distinct from old.tipo then
    raise exception 'O tipo do cargo não pode ser alterado' using errcode = '42501';
  end if;
  if old.chave = 'dono' and (new.permissoes is distinct from old.permissoes
                             or new.chave is distinct from old.chave) then
    raise exception 'O cargo Dono da agência não pode ser alterado' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger cargos_protecao before update on public.cargos
  for each row execute function app.protege_cargos();

-- Membros: ninguém altera o próprio vínculo; só o dono mexe em donos; a agência
-- nunca fica sem dono ativo. Sem usuário logado (sistema, migrações, service role)
-- as regras de autoria não se aplicam, mas a de "sempre um dono" sim.
create or replace function app.protege_membros()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo_dono   boolean;
  v_antigo_dono boolean := false;
begin
  select c.chave = 'dono' into v_novo_dono from public.cargos c where c.id = new.cargo_id;
  if tg_op = 'UPDATE' then
    select c.chave = 'dono' into v_antigo_dono from public.cargos c where c.id = old.cargo_id;
  end if;

  -- app.sistema = 'on' é ligado só pelas funções internas (criar_agencia,
  -- aceitar_convite), que fazem as próprias verificações.
  if auth.uid() is not null and coalesce(current_setting('app.sistema', true), '') <> 'on' then
    if new.pessoa_id = auth.uid() and tg_op = 'UPDATE' then
      raise exception 'Você não pode alterar o próprio vínculo com a agência' using errcode = '42501';
    end if;
    if (coalesce(v_novo_dono, false) or v_antigo_dono) and not app.sou_dono() then
      raise exception 'Só o dono da agência pode definir ou alterar donos' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and v_antigo_dono and old.ativo
     and (not new.ativo or not coalesce(v_novo_dono, false) or new.excluido_em is not null) then
    if not exists (
      select 1 from public.membros m join public.cargos c on c.id = m.cargo_id
      where m.agencia_id = old.agencia_id and m.id <> old.id
        and c.chave = 'dono' and m.ativo and m.excluido_em is null
    ) then
      raise exception 'A agência precisa de pelo menos um dono ativo' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;
revoke execute on function app.protege_membros() from public, anon, authenticated;

create trigger membros_protecao before insert or update on public.membros
  for each row execute function app.protege_membros();

-- ---------------------------------------------------------------------------
-- RLS e privilégios
-- ---------------------------------------------------------------------------

alter table public.agencias enable row level security;
alter table public.pessoas  enable row level security;
alter table public.cargos   enable row level security;
alter table public.unidades enable row level security;
alter table public.membros  enable row level security;

revoke all on public.agencias, public.pessoas, public.cargos, public.unidades, public.membros
  from anon, authenticated;

-- agencias: vê as agências onde tem vínculo; edita só a ativa, com permissão.
-- Criação apenas pela função criar_agencia().
grant select on public.agencias to authenticated;
grant update (nome, marca, dominio) on public.agencias to authenticated;

create policy agencias_ver on public.agencias for select to authenticated
  using (id in (select app.minhas_agencias()));

create policy agencias_editar on public.agencias for update to authenticated
  using (id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

-- pessoas: cada um vê a si mesmo; a equipe vê as pessoas da agência ativa.
-- Cada um edita só nome, avatar e telefone. E-mail e agência ativa mudam por função.
grant select on public.pessoas to authenticated;
grant update (nome, avatar_url, telefone) on public.pessoas to authenticated;

create policy pessoas_ver on public.pessoas for select to authenticated
  using (id = (select auth.uid()) or id in (select app.pessoas_visiveis()));

create policy pessoas_editar_a_si on public.pessoas for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- cargos: equipe da agência ativa vê todos; cada um vê os próprios cargos (em qualquer agência).
grant select on public.cargos to authenticated;
grant insert (agencia_id, nome, tipo, permissoes) on public.cargos to authenticated;
grant update (nome, permissoes, excluido_em) on public.cargos to authenticated;

create policy cargos_ver on public.cargos for select to authenticated
  using (
    (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()))
    or id in (select m.cargo_id from public.membros m where m.pessoa_id = (select auth.uid()))
  );

create policy cargos_criar on public.cargos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));

create policy cargos_editar on public.cargos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));

-- unidades
grant select on public.unidades to authenticated;
grant insert (agencia_id, nome, cor) on public.unidades to authenticated;
grant update (nome, cor, excluido_em) on public.unidades to authenticated;

create policy unidades_ver on public.unidades for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));

create policy unidades_criar on public.unidades for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

create policy unidades_editar on public.unidades for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

-- membros: cada um vê os próprios vínculos; a equipe vê os membros da agência ativa.
-- custo_hora fica fora do grant de leitura.
grant select (id, agencia_id, pessoa_id, cargo_id, unidade_id, ativo,
              criado_em, atualizado_em, criado_por, excluido_em)
  on public.membros to authenticated;
grant insert (agencia_id, pessoa_id, cargo_id, unidade_id, custo_hora, ativo)
  on public.membros to authenticated;
grant update (cargo_id, unidade_id, custo_hora, ativo, excluido_em)
  on public.membros to authenticated;

create policy membros_ver on public.membros for select to authenticated
  using (
    pessoa_id = (select auth.uid())
    or (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()))
  );

create policy membros_criar on public.membros for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));

create policy membros_editar on public.membros for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));

-- Nenhuma política de DELETE: exclusão é lógica (excluido_em).
