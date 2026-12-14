-- Agendamento de reunião: comercial (com lead), com cliente e interna. Pontual ou recorrente
-- (semanal, quinzenal, mensal): a recorrência gera uma reunião por data, cada uma com a sua ata.
-- Os participantes recebem aviso. Quem vê: criador, participantes, o comercial (reuniões
-- comerciais), a equipe do cliente (reuniões do cliente) e quem edita configurações.

create table public.reunioes (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  tipo           text not null check (tipo in ('comercial', 'cliente', 'interna')),
  titulo         text not null check (char_length(btrim(titulo)) between 2 and 160),
  lead_id        uuid,
  cliente_id     uuid,
  inicio         timestamptz not null,
  duracao_min    integer not null default 60 check (duracao_min between 5 and 720),
  link           text check (link is null or char_length(link) <= 500),
  local          text check (local is null or char_length(local) <= 200),
  pauta          text check (pauta is null or char_length(pauta) <= 4000),
  serie_id       uuid,
  recorrencia    text not null default 'nenhuma' check (recorrencia in ('nenhuma', 'semanal', 'quinzenal', 'mensal')),
  status         text not null default 'agendada' check (status in ('agendada', 'realizada', 'cancelada')),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, lead_id) references public.leads (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  constraint reuniao_comercial_tem_lead_ou_cliente check (tipo <> 'cliente' or cliente_id is not null)
);
create index reunioes_agencia_inicio on public.reunioes (agencia_id, inicio) where excluido_em is null;
create trigger reunioes_atualizado_em before update on public.reunioes
  for each row execute function app.tocar_atualizado_em();

create table public.reuniao_participantes (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  reuniao_id     uuid not null,
  membro_id      uuid not null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, reuniao_id) references public.reunioes (agencia_id, id),
  foreign key (agencia_id, membro_id) references public.membros (agencia_id, id)
);
create unique index reuniao_participantes_unico on public.reuniao_participantes (reuniao_id, membro_id)
  where excluido_em is null;
create trigger reuniao_participantes_atualizado_em before update on public.reuniao_participantes
  for each row execute function app.tocar_atualizado_em();

-- Quem participa (lido sem passar pelo RLS, para a política da reunião não entrar em ciclo).
create or replace function app.participo_da_reuniao(p_reuniao uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.reuniao_participantes rp
    join public.membros m on m.agencia_id = rp.agencia_id and m.id = rp.membro_id
    where rp.reuniao_id = p_reuniao and rp.excluido_em is null and m.pessoa_id = auth.uid()
  );
$$;
revoke execute on function app.participo_da_reuniao(uuid) from public, anon;
grant execute on function app.participo_da_reuniao(uuid) to authenticated;

alter table public.reunioes enable row level security;
alter table public.reuniao_participantes enable row level security;
revoke all on public.reunioes, public.reuniao_participantes from anon, authenticated;
grant select on public.reunioes, public.reuniao_participantes to authenticated;

create policy reunioes_ver on public.reunioes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (
      criado_por = (select auth.uid())
      or (select app.participo_da_reuniao(id))
      or (select app.posso('configuracoes.editar'))
      or (tipo = 'comercial' and (select app.posso('propostas.editar')))
      or (tipo = 'cliente' and cliente_id in (select app.clientes_da_equipe()))
    )
  );
create policy reuniao_participantes_ver on public.reuniao_participantes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null
    and exists (select 1 from public.reunioes r where r.agencia_id = reuniao_participantes.agencia_id
                and r.id = reuniao_participantes.reuniao_id)
  );

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao'));

-- Agenda (p_id nulo) ou altera uma reunião. Recorrência só na criação: gera p_repeticoes datas.
create or replace function public.agendar_reuniao(
  p_id uuid, p_tipo text, p_titulo text, p_lead uuid, p_cliente uuid, p_inicio timestamptz,
  p_duracao integer, p_link text, p_local text, p_pauta text, p_participantes uuid[],
  p_recorrencia text, p_repeticoes integer
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia  uuid := app.agencia_ativa();
  v_titulo   text := btrim(coalesce(p_titulo, ''));
  v_recor    text := coalesce(p_recorrencia, 'nenhuma');
  v_reps     integer := case when v_recor = 'nenhuma' then 1 else coalesce(p_repeticoes, 1) end;
  v_serie    uuid;
  v_id       uuid;
  v_primeiro uuid;
  v_ini      timestamptz;
  v_part     uuid[];
  v_membro   uuid;
  v_pessoa   uuid;
  v_mudou    boolean := true;
  i          integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para agendar reuniões.' using errcode = '42501';
  end if;
  if p_tipo not in ('comercial', 'cliente', 'interna') then
    raise exception 'Tipo de reunião inválido.' using errcode = '22023';
  end if;
  if char_length(v_titulo) not between 2 and 160 then
    raise exception 'Dê um título à reunião (de 2 a 160 letras).' using errcode = '22023';
  end if;
  if p_inicio is null then
    raise exception 'Informe a data e a hora.' using errcode = '22023';
  end if;
  if coalesce(p_duracao, 60) not between 5 and 720 then
    raise exception 'Duração inválida (de 5 minutos a 12 horas).' using errcode = '22023';
  end if;
  if v_recor not in ('nenhuma', 'semanal', 'quinzenal', 'mensal') then
    raise exception 'Recorrência inválida.' using errcode = '22023';
  end if;
  if v_reps not between 1 and 52 then
    raise exception 'A recorrência vai de 1 a 52 reuniões.' using errcode = '22023';
  end if;
  if p_id is not null and v_recor <> 'nenhuma' then
    raise exception 'A recorrência só vale ao criar. Para mudar uma reunião, altere uma por vez.' using errcode = '22023';
  end if;

  if p_tipo = 'comercial' then
    if not app.posso('propostas.editar') then
      raise exception 'Reunião comercial é do comercial (quem edita propostas).' using errcode = '42501';
    end if;
    if p_lead is not null and not exists (
      select 1 from public.leads l where l.agencia_id = v_agencia and l.id = p_lead and l.excluido_em is null
    ) then
      raise exception 'Lead não encontrado.' using errcode = 'P0001';
    end if;
    if p_lead is null and p_cliente is null then
      raise exception 'Escolha o lead (ou o cliente) da reunião comercial.' using errcode = '22023';
    end if;
  elsif p_tipo = 'cliente' and (p_cliente is null or p_cliente not in (select app.clientes_da_equipe())) then
    raise exception 'Escolha um cliente seu.' using errcode = 'P0001';
  end if;
  if p_cliente is not null and p_tipo <> 'comercial' and p_cliente not in (select app.clientes_da_equipe()) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(distinct m.id), '{}'::uuid[]) into v_part
  from public.membros m
  where m.agencia_id = v_agencia and m.id = any(coalesce(p_participantes, '{}'::uuid[]))
    and m.ativo and m.excluido_em is null;
  if cardinality(v_part) <> cardinality(array(select distinct x from unnest(coalesce(p_participantes, '{}'::uuid[])) x)) then
    raise exception 'Participante não encontrado.' using errcode = 'P0001';
  end if;

  if p_id is not null then
    select (r.inicio is distinct from p_inicio) into v_mudou from public.reunioes r
      where r.id = p_id and r.agencia_id = v_agencia and r.excluido_em is null and r.status = 'agendada'
        and (r.criado_por = auth.uid() or app.posso('configuracoes.editar')
             or (r.tipo = 'comercial' and app.posso('propostas.editar')));
    if not found then
      raise exception 'Reunião não encontrada, já encerrada ou sem permissão para alterar.' using errcode = 'P0001';
    end if;
    update public.reunioes
       set tipo = p_tipo, titulo = v_titulo, lead_id = p_lead,
           cliente_id = case when p_tipo = 'interna' then null else p_cliente end,
           inicio = p_inicio, duracao_min = coalesce(p_duracao, 60),
           link = nullif(btrim(coalesce(p_link, '')), ''), local = nullif(btrim(coalesce(p_local, '')), ''),
           pauta = nullif(btrim(coalesce(p_pauta, '')), '')
     where id = p_id;
    update public.reuniao_participantes set excluido_em = now()
     where reuniao_id = p_id and agencia_id = v_agencia and excluido_em is null;
    v_primeiro := p_id;
    for v_membro in select unnest(v_part) loop
      insert into public.reuniao_participantes (agencia_id, reuniao_id, membro_id)
      values (v_agencia, p_id, v_membro);
    end loop;
  else
    v_serie := case when v_reps > 1 then gen_random_uuid() end;
    for i in 0 .. v_reps - 1 loop
      v_ini := ((p_inicio at time zone 'America/Sao_Paulo')
        + case v_recor when 'semanal' then make_interval(days => 7 * i)
                       when 'quinzenal' then make_interval(days => 14 * i)
                       when 'mensal' then make_interval(months => i)
                       else interval '0' end) at time zone 'America/Sao_Paulo';
      insert into public.reunioes (agencia_id, tipo, titulo, lead_id, cliente_id, inicio, duracao_min, link,
        local, pauta, serie_id, recorrencia)
      values (v_agencia, p_tipo, v_titulo, p_lead, case when p_tipo = 'interna' then null else p_cliente end,
        v_ini, coalesce(p_duracao, 60), nullif(btrim(coalesce(p_link, '')), ''),
        nullif(btrim(coalesce(p_local, '')), ''), nullif(btrim(coalesce(p_pauta, '')), ''), v_serie, v_recor)
      returning id into v_id;
      if i = 0 then v_primeiro := v_id; end if;
      for v_membro in select unnest(v_part) loop
        insert into public.reuniao_participantes (agencia_id, reuniao_id, membro_id)
        values (v_agencia, v_id, v_membro);
      end loop;
    end loop;
  end if;

  -- aviso aos participantes (nova reunião ou mudança de horário)
  if v_mudou then
    for v_membro in select unnest(v_part) loop
      select m.pessoa_id into v_pessoa from public.membros m where m.agencia_id = v_agencia and m.id = v_membro;
      perform app.notificar(v_agencia, v_pessoa, 'reuniao',
        case when p_id is null then 'Reunião marcada: ' else 'Reunião alterada: ' end || v_titulo,
        to_char(p_inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI')
          || case when v_reps > 1 then ' (e mais ' || (v_reps - 1) || ' em série)' else '' end,
        null, null, null);
    end loop;
  end if;
  return v_primeiro;
end;
$$;

-- Cancela uma reunião ou, com p_serie, esta e as próximas da mesma série.
create or replace function public.cancelar_reuniao(p_id uuid, p_serie boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_r       public.reunioes;
  v_n       integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v_r from public.reunioes
    where id = p_id and agencia_id = v_agencia and excluido_em is null and status = 'agendada'
      and (criado_por = auth.uid() or app.posso('configuracoes.editar')
           or (tipo = 'comercial' and app.posso('propostas.editar')));
  if not found then
    raise exception 'Reunião não encontrada, já encerrada ou sem permissão para cancelar.' using errcode = 'P0001';
  end if;
  update public.reunioes set status = 'cancelada'
   where agencia_id = v_agencia and status = 'agendada' and excluido_em is null
     and (id = p_id or (coalesce(p_serie, false) and serie_id is not null and serie_id = v_r.serie_id
                        and inicio >= v_r.inicio));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Marca como realizada (a ata entra na próxima etapa).
create or replace function public.concluir_reuniao(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.reunioes set status = 'realizada'
   where id = p_id and agencia_id = v_agencia and excluido_em is null and status = 'agendada'
     and (criado_por = auth.uid() or app.participo_da_reuniao(id) or app.posso('configuracoes.editar')
          or (tipo = 'comercial' and app.posso('propostas.editar')));
  if not found then
    raise exception 'Reunião não encontrada, já encerrada ou sem permissão.' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.agendar_reuniao(uuid, text, text, uuid, uuid, timestamptz, integer, text, text, text, uuid[], text, integer) from public, anon;
grant execute on function public.agendar_reuniao(uuid, text, text, uuid, uuid, timestamptz, integer, text, text, text, uuid[], text, integer) to authenticated;
revoke execute on function public.cancelar_reuniao(uuid, boolean) from public, anon;
grant execute on function public.cancelar_reuniao(uuid, boolean) to authenticated;
revoke execute on function public.concluir_reuniao(uuid) from public, anon;
grant execute on function public.concluir_reuniao(uuid) to authenticated;
