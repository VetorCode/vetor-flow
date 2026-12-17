-- Vetor Flow · Equipe: gestor direto (organograma) e presença (online / off-line)
--
-- * Cada membro da equipe pode ter um gestor direto (outro membro da equipe da mesma agência).
--   Quem muda: quem gerencia membros (dono e gestão), por função que impede ciclo.
-- * Presença: o navegador avisa de tempos em tempos que a pessoa está com o sistema aberto.
--   Online = visto nos últimos 3 minutos. Cada pessoa pode escolher aparecer como off-line.
--   Só a equipe da agência vê a presença da equipe; o cliente do portal não vê.

-- ---------------------------------------------------------------------------
-- Gestor direto
-- ---------------------------------------------------------------------------
alter table public.membros add column gestor_id uuid;
alter table public.membros
  add constraint membros_gestor_fk foreign key (agencia_id, gestor_id) references public.membros (agencia_id, id);
alter table public.membros
  add constraint membros_gestor_diferente check (gestor_id is null or gestor_id <> id);
create index membros_gestor on public.membros (gestor_id) where gestor_id is not null;

create or replace function public.definir_gestor(p_membro uuid, p_gestor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_sobe uuid;
  v_passos integer := 0;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('membros.gerenciar') then
    raise exception 'Sem permissão para mudar o gestor.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.membros m join public.cargos c on c.id = m.cargo_id
     where m.id = p_membro and m.agencia_id = v_agencia and m.excluido_em is null and m.ativo and c.tipo = 'equipe'
  ) then
    raise exception 'Pessoa não encontrada na equipe.' using errcode = 'P0001';
  end if;
  if p_gestor is not null then
    if p_gestor = p_membro then
      raise exception 'Uma pessoa não pode ser gestora de si mesma.' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.membros m join public.cargos c on c.id = m.cargo_id
       where m.id = p_gestor and m.agencia_id = v_agencia and m.excluido_em is null and m.ativo and c.tipo = 'equipe'
    ) then
      raise exception 'O gestor precisa ser alguém da equipe.' using errcode = 'P0001';
    end if;
    -- sem ciclo: subindo a partir do novo gestor nunca se chega em quem está sendo mudado
    v_sobe := p_gestor;
    while v_sobe is not null and v_passos < 100 loop
      if v_sobe = p_membro then
        raise exception 'Isso criaria um ciclo no organograma.' using errcode = 'P0001';
      end if;
      select m.gestor_id into v_sobe from public.membros m where m.id = v_sobe and m.agencia_id = v_agencia;
      v_passos := v_passos + 1;
    end loop;
  end if;
  update public.membros set gestor_id = p_gestor where id = p_membro and agencia_id = v_agencia;
end;
$$;
revoke execute on function public.definir_gestor(uuid, uuid) from public, anon;
grant execute on function public.definir_gestor(uuid, uuid) to authenticated;

-- Quem sai da equipe (inativo ou excluído) deixa de ser gestor de alguém.
create or replace function app.limpar_gestor_ao_sair()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (not new.ativo or new.excluido_em is not null) and (old.ativo and old.excluido_em is null) then
    -- só zera o gestor dos outros: não passa pela regra "ninguém altera o próprio vínculo"
    perform set_config('app.sistema', 'on', true);
    update public.membros set gestor_id = null where gestor_id = new.id and agencia_id = new.agencia_id;
    perform set_config('app.sistema', '', true);
  end if;
  return new;
end;
$$;
revoke execute on function app.limpar_gestor_ao_sair() from public, anon, authenticated;
create trigger membros_limpa_gestor after update on public.membros
  for each row execute function app.limpar_gestor_ao_sair();

-- ---------------------------------------------------------------------------
-- Presença
-- ---------------------------------------------------------------------------
create table public.presencas (
  pessoa_id     uuid primary key references public.pessoas (id) on delete cascade,
  visto_em      timestamptz not null default now(),
  aparecer      boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create trigger presencas_atualizado_em before update on public.presencas
  for each row execute function app.tocar_atualizado_em();
alter table public.presencas enable row level security;
revoke all on public.presencas from anon, authenticated;
-- sem política e sem grant: tudo passa pelas funções abaixo

create or replace function public.registrar_presenca()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre para continuar.' using errcode = '42501';
  end if;
  insert into public.presencas (pessoa_id, visto_em) values (auth.uid(), now())
  on conflict (pessoa_id) do update set visto_em = now();
end;
$$;
revoke execute on function public.registrar_presenca() from public, anon;
grant execute on function public.registrar_presenca() to authenticated;

create or replace function public.definir_aparecer_online(p_aparecer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_aparecer is null then
    raise exception 'Entre para continuar.' using errcode = '42501';
  end if;
  insert into public.presencas (pessoa_id, visto_em, aparecer) values (auth.uid(), now(), p_aparecer)
  on conflict (pessoa_id) do update set aparecer = p_aparecer;
end;
$$;
revoke execute on function public.definir_aparecer_online(boolean) from public, anon;
grant execute on function public.definir_aparecer_online(boolean) to authenticated;

create or replace function public.meu_aparecer_online()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.aparecer from public.presencas p where p.pessoa_id = auth.uid()), true);
$$;
revoke execute on function public.meu_aparecer_online() from public, anon;
grant execute on function public.meu_aparecer_online() to authenticated;

-- Presença da equipe da agência ativa. Quem escolheu aparecer como off-line volta sem horário
-- (para os outros); a própria pessoa sempre se vê como está.
create or replace function public.presenca_da_equipe()
returns table (pessoa_id uuid, online boolean, visto_em timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or app.agencia_ativa() is null or not app.sou_equipe() then
    raise exception 'Sem permissão para ver a presença.' using errcode = '42501';
  end if;
  return query
  select m.pessoa_id,
         coalesce((p.aparecer or m.pessoa_id = auth.uid()) and p.visto_em > now() - interval '3 minutes', false),
         case when p.aparecer or m.pessoa_id = auth.uid() then p.visto_em end
  from public.membros m
  join public.cargos c on c.id = m.cargo_id
  left join public.presencas p on p.pessoa_id = m.pessoa_id
  where m.agencia_id = app.agencia_ativa() and m.excluido_em is null and m.ativo and c.tipo = 'equipe';
end;
$$;
revoke execute on function public.presenca_da_equipe() from public, anon;
grant execute on function public.presenca_da_equipe() to authenticated;
