-- Vetor Flow · Fase 0 · Clientes, contatos, acessos de cliente e convites
--
-- Usuários de cliente são membros com cargo do tipo 'cliente' e só enxergam
-- os clientes ligados a eles em acessos_cliente.

create table public.clientes (
  id                 uuid primary key default gen_random_uuid(),
  agencia_id         uuid not null references public.agencias (id) on delete cascade,
  nome               text not null check (length(btrim(nome)) between 2 and 120),
  codigo             text,
  segmento           text,
  status             text not null default 'ativo'
                     check (status in ('prospect', 'ativo', 'pausado', 'encerrado')),
  responsavel_id     uuid,
  site               text,
  redes              jsonb not null default '{}'::jsonb,
  rodadas_ajuste     integer not null default 2 check (rodadas_ajuste between 0 and 20),
  cobra_rodada_extra boolean not null default false,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  criado_por         uuid default auth.uid(),
  excluido_em        timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, codigo),
  foreign key (agencia_id, responsavel_id) references public.membros (agencia_id, id)
);
comment on column public.clientes.rodadas_ajuste is 'Rodadas de ajuste por peça incluídas (padrão 2).';

create trigger clientes_atualizado_em before update on public.clientes
  for each row execute function app.tocar_atualizado_em();

create table public.contatos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  nome          text not null check (length(btrim(nome)) between 2 and 120),
  email         text,
  telefone      text,
  cargo         text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create index contatos_cliente on public.contatos (cliente_id);

create trigger contatos_atualizado_em before update on public.contatos
  for each row execute function app.tocar_atualizado_em();

create table public.acessos_cliente (
  id                  uuid primary key default gen_random_uuid(),
  agencia_id          uuid not null references public.agencias (id) on delete cascade,
  pessoa_id           uuid not null,
  cliente_id          uuid not null,
  pode_solicitar      boolean not null default true,
  pode_comentar       boolean not null default true,
  pode_aprovar        boolean not null default false,
  pode_ver_contrato   boolean not null default false,
  pode_ver_resultados boolean not null default false,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  criado_por          uuid default auth.uid(),
  excluido_em         timestamptz,
  unique (cliente_id, pessoa_id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  -- a pessoa precisa ser membro da mesma agência
  foreign key (agencia_id, pessoa_id) references public.membros (agencia_id, pessoa_id)
);
create index acessos_cliente_pessoa on public.acessos_cliente (pessoa_id);

create trigger acessos_cliente_atualizado_em before update on public.acessos_cliente
  for each row execute function app.tocar_atualizado_em();

create table public.convites (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  email         text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  cargo_id      uuid not null,
  cliente_id    uuid,
  -- para convites de cliente: { pode_solicitar, pode_comentar, pode_aprovar, ... }
  acesso        jsonb not null default '{}'::jsonb,
  expira_em     timestamptz not null default now() + interval '7 days',
  aceito_em     timestamptz,
  aceito_por    uuid,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  foreign key (agencia_id, cargo_id) references public.cargos (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create index convites_email on public.convites (email) where aceito_em is null;

create trigger convites_atualizado_em before update on public.convites
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Funções de acesso
-- ---------------------------------------------------------------------------

-- Clientes ligados à pessoa logada na agência ativa (para usuários de cliente).
create or replace function app.meus_clientes()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ac.cliente_id
  from public.acessos_cliente ac
  where ac.pessoa_id = auth.uid()
    and ac.agencia_id = app.agencia_ativa()
    and ac.excluido_em is null
    and app.sou_membro();
$$;

-- Quem pode criar/editar um convite: membros.gerenciar para qualquer cargo
-- (dono só convida dono se for dono); clientes.editar para convites de cliente.
create or replace function app.pode_gerir_convite(p_cargo uuid, p_cliente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case c.tipo
    when 'equipe' then app.posso('membros.gerenciar')
                       and (c.chave is distinct from 'dono' or app.sou_dono())
    when 'cliente' then app.posso('membros.gerenciar') or app.posso('clientes.editar')
  end
  from public.cargos c
  where c.id = p_cargo;
$$;

revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function app.protege_membros() from authenticated;

-- ---------------------------------------------------------------------------
-- Validações
-- ---------------------------------------------------------------------------

-- Acesso de cliente só para quem tem cargo do tipo cliente.
create or replace function app.valida_acesso_cliente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.membros m join public.cargos c on c.id = m.cargo_id
    where m.agencia_id = new.agencia_id and m.pessoa_id = new.pessoa_id and c.tipo = 'cliente'
  ) then
    raise exception 'Acesso de cliente só pode ser dado a um membro com cargo de cliente'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_acesso_cliente() from public, anon, authenticated;

create trigger acessos_cliente_validacao before insert or update on public.acessos_cliente
  for each row execute function app.valida_acesso_cliente();

-- Convite de cliente exige cliente_id; convite de equipe não tem cliente_id.
create or replace function app.valida_convite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text;
begin
  select tipo into v_tipo from public.cargos where id = new.cargo_id;
  if v_tipo = 'cliente' and new.cliente_id is null then
    raise exception 'Convite de cliente precisa indicar o cliente' using errcode = '23514';
  end if;
  if v_tipo = 'equipe' and new.cliente_id is not null then
    raise exception 'Convite de equipe não leva cliente' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_convite() from public, anon, authenticated;

create trigger convites_validacao before insert or update on public.convites
  for each row execute function app.valida_convite();

-- ---------------------------------------------------------------------------
-- RLS e privilégios
-- ---------------------------------------------------------------------------

alter table public.clientes        enable row level security;
alter table public.contatos        enable row level security;
alter table public.acessos_cliente enable row level security;
alter table public.convites        enable row level security;

revoke all on public.clientes, public.contatos, public.acessos_cliente, public.convites
  from anon, authenticated;

-- clientes: equipe vê todos da agência ativa; usuário de cliente vê só os seus.
grant select on public.clientes to authenticated;
grant insert (agencia_id, nome, codigo, segmento, status, responsavel_id, site, redes,
              rodadas_ajuste, cobra_rodada_extra)
  on public.clientes to authenticated;
grant update (nome, codigo, segmento, status, responsavel_id, site, redes,
              rodadas_ajuste, cobra_rodada_extra, excluido_em)
  on public.clientes to authenticated;

create policy clientes_ver on public.clientes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or id in (select app.meus_clientes()))
  );

create policy clientes_criar on public.clientes for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

create policy clientes_editar on public.clientes for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- contatos: só equipe.
grant select on public.contatos to authenticated;
grant insert (agencia_id, cliente_id, nome, email, telefone, cargo) on public.contatos to authenticated;
grant update (nome, email, telefone, cargo, excluido_em) on public.contatos to authenticated;

create policy contatos_ver on public.contatos for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));

create policy contatos_criar on public.contatos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

create policy contatos_editar on public.contatos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- acessos_cliente: equipe vê todos; o próprio usuário de cliente vê os seus.
grant select on public.acessos_cliente to authenticated;
grant insert (agencia_id, pessoa_id, cliente_id, pode_solicitar, pode_comentar, pode_aprovar,
              pode_ver_contrato, pode_ver_resultados)
  on public.acessos_cliente to authenticated;
grant update (pode_solicitar, pode_comentar, pode_aprovar, pode_ver_contrato,
              pode_ver_resultados, excluido_em)
  on public.acessos_cliente to authenticated;

create policy acessos_cliente_ver on public.acessos_cliente for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or pessoa_id = (select auth.uid()))
  );

create policy acessos_cliente_criar on public.acessos_cliente for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

create policy acessos_cliente_editar on public.acessos_cliente for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- convites: quem pode gerir aquele tipo de convite. Aceite só por aceitar_convite().
grant select on public.convites to authenticated;
grant insert (agencia_id, email, cargo_id, cliente_id, acesso, expira_em) on public.convites to authenticated;
grant update (expira_em, excluido_em) on public.convites to authenticated;

create policy convites_ver on public.convites for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and app.pode_gerir_convite(cargo_id, cliente_id));

create policy convites_criar on public.convites for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and app.pode_gerir_convite(cargo_id, cliente_id));

create policy convites_editar on public.convites for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and app.pode_gerir_convite(cargo_id, cliente_id))
  with check (agencia_id = (select app.agencia_ativa()) and app.pode_gerir_convite(cargo_id, cliente_id));
