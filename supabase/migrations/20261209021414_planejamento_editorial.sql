-- Planejamento editorial por cliente (anual, semestral e mensal), com frentes e temas ligados às peças;
-- ícone e cor por tipo de serviço; serviços que faltavam no cadastro.
-- Acesso: só a equipe que atende o cliente enxerga; criar e editar exige 'pedidos.triar' (atendimento e gestão).

-- 1) aparência do serviço
alter table public.servicos
  add column icone text check (icone is null or icone ~ '^[a-z0-9-]{1,30}$'),
  add column cor text check (cor is null or cor ~ '^#[0-9a-fA-F]{6}$');
grant update (icone, cor) on public.servicos to authenticated;

update public.servicos set icone = 'palette', cor = '#a855f7' where nome ilike 'design%' and icone is null;
update public.servicos set icone = 'clapperboard', cor = '#f97316' where nome ilike 'motion%' and icone is null;
update public.servicos set icone = 'smartphone', cor = '#ec4899' where nome ilike 'social media%' and icone is null;
update public.servicos set icone = 'megaphone', cor = '#2563eb' where nome ilike 'tr_fego pago%' and icone is null;

-- 2) serviços que faltavam (uma entrega padrão em cada; o fluxo de tarefas se ajusta em Configurações)
do $$
declare
  v_ag uuid;
  v_ordem integer;
  r record;
begin
  for v_ag in select id from public.agencias loop
    select coalesce(max(ordem), 0) into v_ordem from public.servicos where agencia_id = v_ag;
    for r in
      select * from (values
        ('Marketing estratégico', 'hora',   'compass',     '#0e7c74', 'Entrega de marketing estratégico'),
        ('Inbound marketing',     'peca',   'magnet',      '#16a34a', 'Conteúdo de inbound'),
        ('Audiovisual',           'diaria', 'video',       '#dc2626', 'Produção audiovisual'),
        ('Site',                  'peca',   'globe',       '#0891b2', 'Página de site'),
        ('Design e branding',     'peca',   'badge-check', '#7c3aed', 'Entrega de branding')
      ) as t(nome, medida, icone, cor, formato)
    loop
      if not exists (select 1 from public.servicos s where s.agencia_id = v_ag and s.excluido_em is null and lower(s.nome) = lower(r.nome)) then
        v_ordem := v_ordem + 1;
        with novo as (
          insert into public.servicos (agencia_id, nome, medida, ordem, icone, cor)
          values (v_ag, r.nome, r.medida, v_ordem, r.icone, r.cor)
          returning id
        )
        insert into public.formatos (agencia_id, servico_id, nome, ordem)
        select v_ag, novo.id, r.formato, 1 from novo;
      end if;
    end loop;
  end loop;
end $$;

-- 3) planejamento editorial
create table public.planejamentos_editoriais (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  nivel         text not null check (nivel in ('anual', 'semestral', 'mensal')),
  inicio        date not null,
  fim           date not null,
  titulo        text not null check (char_length(titulo) between 1 and 120),
  diretriz      text check (diretriz is null or char_length(diretriz) <= 4000),
  pai_id        uuid,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  check (fim >= inicio),
  unique (agencia_id, id),
  unique (agencia_id, id, cliente_id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, pai_id) references public.planejamentos_editoriais (agencia_id, id)
);
create index planejamentos_editoriais_cliente on public.planejamentos_editoriais (agencia_id, cliente_id, inicio)
  where excluido_em is null;

create table public.temas_editoriais (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  cliente_id       uuid not null,
  planejamento_id  uuid not null,
  frente           text not null check (char_length(frente) between 1 and 60),
  nome             text not null check (char_length(nome) between 1 and 120),
  descricao        text check (descricao is null or char_length(descricao) <= 2000),
  cor              text not null default '#0e7c74' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  ordem            integer not null default 0,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, id, cliente_id),
  foreign key (agencia_id, planejamento_id, cliente_id)
    references public.planejamentos_editoriais (agencia_id, id, cliente_id)
);
create index temas_editoriais_planejamento on public.temas_editoriais (agencia_id, planejamento_id)
  where excluido_em is null;

create trigger planejamentos_editoriais_atualizado_em before update on public.planejamentos_editoriais
  for each row execute function app.tocar_atualizado_em();
create trigger temas_editoriais_atualizado_em before update on public.temas_editoriais
  for each row execute function app.tocar_atualizado_em();

alter table public.planejamentos_editoriais enable row level security;
alter table public.temas_editoriais enable row level security;
revoke all on public.planejamentos_editoriais, public.temas_editoriais from anon, authenticated;

grant select on public.planejamentos_editoriais, public.temas_editoriais to authenticated;
grant insert (agencia_id, cliente_id, nivel, inicio, fim, titulo, diretriz, pai_id)
  on public.planejamentos_editoriais to authenticated;
grant update (nivel, inicio, fim, titulo, diretriz, pai_id, excluido_em)
  on public.planejamentos_editoriais to authenticated;
grant insert (agencia_id, cliente_id, planejamento_id, frente, nome, descricao, cor, ordem)
  on public.temas_editoriais to authenticated;
grant update (frente, nome, descricao, cor, ordem, excluido_em)
  on public.temas_editoriais to authenticated;

create policy planejamentos_editoriais_ver on public.planejamentos_editoriais for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
         and cliente_id in (select app.clientes_da_equipe()));
create policy planejamentos_editoriais_criar on public.planejamentos_editoriais for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
              and cliente_id in (select app.clientes_da_equipe()));
create policy planejamentos_editoriais_editar on public.planejamentos_editoriais for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
         and cliente_id in (select app.clientes_da_equipe()))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

create policy temas_editoriais_ver on public.temas_editoriais for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
         and cliente_id in (select app.clientes_da_equipe()));
create policy temas_editoriais_criar on public.temas_editoriais for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
              and cliente_id in (select app.clientes_da_equipe()));
create policy temas_editoriais_editar on public.temas_editoriais for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
         and cliente_id in (select app.clientes_da_equipe()))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

-- 4) tema na peça
alter table public.pecas add column tema_id uuid;
alter table public.pecas
  add constraint pecas_agencia_id_tema_id_cliente_fkey
  foreign key (agencia_id, tema_id, cliente_id) references public.temas_editoriais (agencia_id, id, cliente_id);
create index pecas_tema on public.pecas (agencia_id, tema_id) where tema_id is not null and excluido_em is null;

-- a peça só ganha tema do mesmo cliente; quem triar pode trocar
create or replace function public.definir_tema_peca(p_peca uuid, p_tema uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag      uuid := app.agencia_ativa();
  v_cliente uuid;
begin
  if not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para definir o tema da peça' using errcode = '42501';
  end if;

  select p.cliente_id into v_cliente
  from public.pecas p
  where p.id = p_peca and p.agencia_id = v_ag and p.excluido_em is null
    and p.cliente_id in (select app.clientes_da_equipe());
  if v_cliente is null then
    raise exception 'Peça não encontrada' using errcode = 'P0002';
  end if;

  if p_tema is not null and not exists (
    select 1 from public.temas_editoriais t
    where t.id = p_tema and t.agencia_id = v_ag and t.cliente_id = v_cliente and t.excluido_em is null
  ) then
    raise exception 'Tema não encontrado para este cliente' using errcode = 'P0002';
  end if;

  update public.pecas set tema_id = p_tema where id = p_peca and agencia_id = v_ag;
end;
$$;
revoke execute on function public.definir_tema_peca(uuid, uuid) from public, anon;
grant execute on function public.definir_tema_peca(uuid, uuid) to authenticated;
