-- Calendário: feriados nacionais nos prazos e datas comemorativas por cliente, com lembrete antecipado.
--
-- * app.feriado_nacional(data): feriados nacionais que não têm expediente (inclui a Sexta-feira Santa,
--   que muda a cada ano com a Páscoa). Os prazos em dias úteis passam a pular sábado, domingo e feriado.
--   Carnaval, Quarta de Cinzas e Corpus Christi são "pontos facultativos": aparecem no calendário
--   (src/lib/feriados.ts), mas não contam como feriado nos prazos.
-- * datas_comemorativas: datas do cliente (todo ano ou só em um ano) com antecedência do lembrete.
-- * Todo dia de manhã (pg_cron, quando existir) cada data que entrou na janela de antecedência avisa a
--   equipe do cliente, uma vez por ocorrência.

-- ---------------------------------------------------------------------------
-- 1. Feriados nacionais e dias úteis
-- ---------------------------------------------------------------------------

create or replace function app.pascoa(p_ano integer)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  a integer := p_ano % 19;
  b integer := p_ano / 100;
  c integer := p_ano % 100;
  d integer := b / 4;
  e integer := b % 4;
  f integer := (b + 8) / 25;
  g integer := (b - f + 1) / 3;
  h integer := (19 * a + b - d - g + 15) % 30;
  i integer := c / 4;
  k integer := c % 4;
  l integer := (32 + 2 * e + 2 * i - h - k) % 7;
  m integer := (a + 11 * h + 22 * l) / 451;
  mes integer := (h + l - 7 * m + 114) / 31;
  dia integer := ((h + l - 7 * m + 114) % 31) + 1;
begin
  return make_date(p_ano, mes, dia);
end;
$$;

create or replace function app.feriado_nacional(p_data date)
returns text
language sql
immutable
set search_path = ''
as $$
  select case (extract(month from p_data)::integer * 100 + extract(day from p_data)::integer)
    when 101 then 'Confraternização Universal'
    when 421 then 'Tiradentes'
    when 501 then 'Dia do Trabalho'
    when 907 then 'Independência do Brasil'
    when 1012 then 'Nossa Senhora Aparecida'
    when 1102 then 'Finados'
    when 1115 then 'Proclamação da República'
    when 1120 then 'Dia da Consciência Negra'
    when 1225 then 'Natal'
    else case when p_data = app.pascoa(extract(year from p_data)::integer) - 2 then 'Sexta-feira Santa' end
  end;
$$;

create or replace function app.somar_dias_uteis(p_data date, p_dias integer)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  d date := p_data;
  n integer := abs(p_dias);
  passo integer := case when p_dias < 0 then -1 else 1 end;
begin
  while n > 0 loop
    d := d + passo;
    if extract(isodow from d) < 6 and app.feriado_nacional(d) is null then
      n := n - 1;
    end if;
  end loop;
  return d;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Datas comemorativas do cliente
-- ---------------------------------------------------------------------------

create table public.datas_comemorativas (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  cliente_id       uuid not null,
  titulo           text not null check (length(btrim(titulo)) between 2 and 120),
  dia              smallint not null check (dia between 1 and 31),
  mes              smallint not null check (mes between 1 and 12),
  -- vazio: repete todo ano; preenchido: vale só naquele ano
  ano              smallint check (ano is null or ano between 2020 and 2100),
  antecedencia_dias smallint not null default 21 check (antecedencia_dias between 0 and 90),
  observacao       text check (observacao is null or length(observacao) <= 500),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  -- dia que existe no mês (29/02 vale: nos anos sem 29, cai em 28/02)
  check (dia <= (array[31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])[mes])
);
create index datas_comemorativas_cliente on public.datas_comemorativas (cliente_id) where excluido_em is null;

create trigger datas_comemorativas_atualizado_em before update on public.datas_comemorativas
  for each row execute function app.tocar_atualizado_em();
create trigger datas_comemorativas_atividade after insert or update on public.datas_comemorativas
  for each row execute function app.registrar_atividade();

alter table public.datas_comemorativas enable row level security;
revoke all on public.datas_comemorativas from anon, authenticated;
grant select on public.datas_comemorativas to authenticated;
grant insert (agencia_id, cliente_id, titulo, dia, mes, ano, antecedencia_dias, observacao) on public.datas_comemorativas to authenticated;
grant update (titulo, dia, mes, ano, antecedencia_dias, observacao, excluido_em) on public.datas_comemorativas to authenticated;

create policy datas_comemorativas_ver on public.datas_comemorativas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy datas_comemorativas_criar on public.datas_comemorativas for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy datas_comemorativas_editar on public.datas_comemorativas for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- ---------------------------------------------------------------------------
-- 3. Lembretes antecipados
-- ---------------------------------------------------------------------------

-- O aviso passa a poder apontar para o cliente (a data comemorativa não tem pedido nem peça).
alter table public.notificacoes add column cliente_id uuid;
alter table public.notificacoes
  add constraint notificacoes_cliente_fk foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id);
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes
  add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada', 'data_comemorativa'));
grant select (cliente_id) on public.notificacoes to service_role;

-- Quais ocorrências já avisaram (só a rotina diária mexe aqui).
create table public.datas_lembretes (
  data_id    uuid not null references public.datas_comemorativas (id) on delete cascade,
  ocorrencia date not null,
  agencia_id uuid not null references public.agencias (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (data_id, ocorrencia)
);
alter table public.datas_lembretes enable row level security;
revoke all on public.datas_lembretes from anon, authenticated;

-- Próxima vez que a data acontece, a partir de p_hoje (nula se era só de um ano que já passou).
create or replace function app.proxima_ocorrencia(p_dia integer, p_mes integer, p_ano integer, p_hoje date)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ano integer := coalesce(p_ano, extract(year from p_hoje)::integer);
  v_d date;
begin
  v_d := make_date(v_ano, p_mes, case when p_mes = 2 and p_dia = 29 and not ((v_ano % 4 = 0 and v_ano % 100 <> 0) or v_ano % 400 = 0) then 28 else p_dia end);
  if v_d >= p_hoje then
    return v_d;
  end if;
  if p_ano is not null then
    return null;
  end if;
  v_ano := v_ano + 1;
  return make_date(v_ano, p_mes, case when p_mes = 2 and p_dia = 29 and not ((v_ano % 4 = 0 and v_ano % 100 <> 0) or v_ano % 400 = 0) then 28 else p_dia end);
end;
$$;

create or replace function app.gerar_lembretes_datas(p_hoje date default app.hoje())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_oc date;
  v_n integer := 0;
  v_dias integer;
begin
  for r in
    select dc.id, dc.agencia_id, dc.cliente_id, dc.titulo, dc.dia, dc.mes, dc.ano, dc.antecedencia_dias, cl.nome as cliente
    from public.datas_comemorativas dc
    join public.clientes cl on cl.agencia_id = dc.agencia_id and cl.id = dc.cliente_id
    where dc.excluido_em is null and cl.excluido_em is null and cl.status in ('ativo', 'prospect')
  loop
    v_oc := app.proxima_ocorrencia(r.dia, r.mes, r.ano, p_hoje);
    continue when v_oc is null or p_hoje < v_oc - r.antecedencia_dias;
    insert into public.datas_lembretes (data_id, ocorrencia, agencia_id) values (r.id, v_oc, r.agencia_id)
    on conflict do nothing;
    continue when not found;

    v_dias := v_oc - p_hoje;
    insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id)
    select r.agencia_id, x.pessoa_id, 'data_comemorativa',
           left('Data comemorativa chegando: ' || r.titulo || ' (' || r.cliente || ')', 200),
           left('Dia ' || to_char(v_oc, 'DD/MM') || case when v_dias = 0 then ', é hoje.' when v_dias = 1 then ', é amanhã.' else ', faltam ' || v_dias || ' dias.' end
                || ' Hora de planejar a campanha e as postagens.', 500),
           r.cliente_id
    from (
      select ce.pessoa_id from public.cliente_equipe ce
      where ce.agencia_id = r.agencia_id and ce.cliente_id = r.cliente_id and ce.excluido_em is null
      union
      select m2.pessoa_id from public.clientes cl
      join public.membros m2 on m2.agencia_id = cl.agencia_id and m2.id = cl.responsavel_id
      where cl.agencia_id = r.agencia_id and cl.id = r.cliente_id
    ) x
    join public.membros m on m.agencia_id = r.agencia_id and m.pessoa_id = x.pessoa_id and m.ativo and m.excluido_em is null
    join public.cargos c on c.id = m.cargo_id and c.tipo = 'equipe';
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function app.gerar_lembretes_datas(date) from public, anon, authenticated;

-- Roda todo dia às 06:00 (horário de Brasília), onde o pg_cron existir (no Supabase, sim).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('lembretes-datas-comemorativas', '0 9 * * *', 'select app.gerar_lembretes_datas()');
  end if;
end
$$;
