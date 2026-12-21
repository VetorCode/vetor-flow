-- A origem é provisionada pelo administrador. O webhook nunca escolhe a agência.
create table app.pulse_origens (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias(id),
  instancia uuid not null unique,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz
);
alter table app.pulse_origens enable row level security;
revoke all on app.pulse_origens from public, anon, authenticated, service_role;

-- Mesma identificação da Vetor usada pela importação Base44. Não inferir pelo nome.
insert into app.pulse_origens(agencia_id,instancia)
select a.id,'c6e65ad7-8f2d-44be-9c44-8017087f5aa9'
from public.agencias a join public.propostas p on p.agencia_id=a.id
where p.slug='complem-874d9a53' and a.plano='interno' and a.excluido_em is null;

-- Uma FK que contém NULL deixa de verificar a referência inteira. Usar um
-- escopo não nulo mantém a integridade também nos grupos sem cliente.
do $$
declare tabela text;
begin
  foreach tabela in array array['pulse_grupos','pulse_participantes','pulse_mensagens',
                                'pulse_eventos','pulse_agent_runs','pulse_historicos'] loop
    execute format('alter table public.%I alter column cliente_id drop not null,
      add foreign key (agencia_id) references public.agencias(id)',tabela);
    if tabela <> 'pulse_historicos' then
      execute format('alter table public.%I add column escopo text
        generated always as (coalesce(cliente_id::text,''sem_cliente'')) stored not null',tabela);
    end if;
    if tabela in ('pulse_grupos','pulse_participantes','pulse_mensagens') then
      execute format('alter table public.%I add unique(agencia_id,escopo,id)',tabela);
    end if;
  end loop;
end $$;

alter table public.pulse_mensagens
  drop constraint pulse_mensagens_agencia_id_cliente_id_grupo_id_fkey,
  drop constraint pulse_mensagens_agencia_id_cliente_id_participante_id_fkey,
  add foreign key(agencia_id,escopo,grupo_id) references public.pulse_grupos(agencia_id,escopo,id),
  add foreign key(agencia_id,escopo,participante_id) references public.pulse_participantes(agencia_id,escopo,id);
alter table public.pulse_eventos
  drop constraint pulse_eventos_agencia_id_cliente_id_mensagem_id_fkey,
  add foreign key(agencia_id,escopo,mensagem_id) references public.pulse_mensagens(agencia_id,escopo,id);
alter table public.pulse_agent_runs
  drop constraint pulse_agent_runs_agencia_id_cliente_id_mensagem_id_fkey,
  add foreign key(agencia_id,escopo,mensagem_id) references public.pulse_mensagens(agencia_id,escopo,id);
create unique index pulse_remetente_sem_cliente on public.pulse_participantes(agencia_id,remetente)
  where cliente_id is null;

create function public.pulse_agencia_origem() returns uuid
language sql stable security definer set search_path='' as $$
  select a.id from app.pulse_origens o join public.agencias a on a.id=o.agencia_id
  where o.instancia='c6e65ad7-8f2d-44be-9c44-8017087f5aa9' and o.excluido_em is null
    and a.status='ativa' and a.excluido_em is null
$$;
revoke all on function public.pulse_agencia_origem() from public,anon,authenticated,service_role;
grant execute on function public.pulse_agencia_origem() to vetor_pulse_worker;

alter policy pulse_ingestao_grupos on public.pulse_grupos using (
  ativo and excluido_em is null and agencia_id=(select public.pulse_agencia_origem()));
alter policy pulse_ingestao_travar on public.pulse_grupos using (
  ativo and excluido_em is null and agencia_id=(select public.pulse_agencia_origem()));

-- A primeira entrega pode chegar depois da segunda. A retomada manual continua
-- a estabelecer o corte de captura, sem reabrir grupos pausados ou excluídos.
create function public.pulse_descobrir(p_jid text,p_nome text) returns boolean
language plpgsql security definer set search_path='' as $$
declare agencia uuid := public.pulse_agencia_origem();
begin
  if agencia is null then raise exception 'Origem Pulse indisponível'; end if;
  insert into public.pulse_grupos(agencia_id,jid,nome,inicio)
    values(agencia,p_jid,left(coalesce(nullif(btrim(p_nome),''),p_jid),120),'epoch')
    on conflict(jid) do nothing;
  return exists(select 1 from public.pulse_grupos where jid=p_jid
    and agencia_id=agencia and ativo and excluido_em is null);
end $$;
revoke all on function public.pulse_descobrir(text,text) from public,anon,authenticated,service_role;
grant execute on function public.pulse_descobrir(text,text) to vetor_pulse_worker;

alter policy pulse_ingestao_participantes on public.pulse_participantes using (
  excluido_em is null and exists(select 1 from public.pulse_grupos g
    where g.agencia_id=pulse_participantes.agencia_id and g.escopo=pulse_participantes.escopo));
alter policy pulse_criar_participante on public.pulse_participantes with check (
  excluido_em is null and papel in ('cliente','desconhecido','cs_vetor','operacao_vetor')
  and exists(select 1 from public.pulse_grupos g where g.agencia_id=pulse_participantes.agencia_id
    and g.cliente_id is not distinct from pulse_participantes.cliente_id));
