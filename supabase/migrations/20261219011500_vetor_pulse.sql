-- Vetor Pulse. Uma instância whatchdog, grupos ativados pela equipe.
create table public.pulse_grupos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  jid text not null unique check(jid ~ '^[0-9]+(-[0-9]+)?@g\.us$'),
  nome text not null check(length(trim(nome)) between 1 and 120),
  ativo boolean not null default true, inicio timestamptz not null default clock_timestamp(),
  sla_minutos int not null default 60 check(sla_minutos between 1 and 43200)
);

create table public.pulse_participantes (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  remetente text not null, nome text not null,
  papel text not null default 'desconhecido' check(papel in ('cliente','stakeholder','cs_vetor','operacao_vetor','desconhecido')),
  unique(agencia_id,cliente_id,remetente)
);

create table public.pulse_mensagens (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  grupo_id uuid not null, participante_id uuid not null, externa_id text not null, citada_id text,
  enviada_em timestamptz not null, tipo text not null, texto text not null,
  estado text not null default 'fila' check(estado in ('fila','processando','concluida','revisao','erro')),
  tentativas int not null default 0, proxima_em timestamptz default now(),
  unique(grupo_id,externa_id),
  foreign key(agencia_id,cliente_id,grupo_id) references public.pulse_grupos(agencia_id,cliente_id,id),
  foreign key(agencia_id,cliente_id,participante_id) references public.pulse_participantes(agencia_id,cliente_id,id)
);

create table public.pulse_agent_runs (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  mensagem_id uuid not null, modelo text not null, resultado text, fim timestamptz,
  foreign key(agencia_id,cliente_id,mensagem_id) references public.pulse_mensagens(agencia_id,cliente_id,id)
);

create table public.pulse_eventos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  mensagem_id uuid not null, tipo text not null check(tipo in ('pedido','prazo','aprovacao','decisao','bloqueio','reclamacao','mudanca_escopo','risco','elogio')),
  resumo text not null check(length(btrim(resumo)) between 1 and 600),
  evidencia text not null check(length(btrim(evidencia)) between 1 and 1200),
  confianca numeric not null check(confianca between 0 and 1),
  estado text not null default 'pendente' check(estado in ('pendente','confirmado','resolvido','descartado')),
  prazo timestamptz, responsavel_id uuid, resolvido_em timestamptz, versao int not null default 1,
  unique(mensagem_id,tipo,evidencia),
  foreign key(agencia_id,cliente_id,mensagem_id) references public.pulse_mensagens(agencia_id,cliente_id,id),
  foreign key(agencia_id,responsavel_id) references public.membros(agencia_id,id)
);

create table public.pulse_historicos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null, cliente_id uuid not null,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key (agencia_id,cliente_id) references public.clientes(agencia_id,id),
  unique(agencia_id,cliente_id,id),
  entidade text not null, registro_id uuid not null, antes jsonb, depois jsonb not null
);

create index pulse_tempo on public.pulse_mensagens(grupo_id,enviada_em);
create index pulse_fila on public.pulse_mensagens(proxima_em) where estado in ('fila','processando');
create index pulse_inbox on public.pulse_eventos(agencia_id,estado,criado_em desc);
create index pulse_trilha on public.pulse_historicos(registro_id,criado_em);

create function app.pulse_auditar() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.pulse_historicos(agencia_id,cliente_id,entidade,registro_id,antes,depois)
  values(new.agencia_id,new.cliente_id,tg_table_name,new.id,to_jsonb(old),to_jsonb(new));
  return new;
end $$;
revoke all on function app.pulse_auditar() from public,anon,authenticated;

do $$
declare tabela text;
begin
  foreach tabela in array array['pulse_grupos','pulse_participantes','pulse_mensagens','pulse_agent_runs','pulse_eventos','pulse_historicos'] loop
    execute format('alter table public.%I enable row level security',tabela);
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',tabela);
    execute format('grant select on public.%I to authenticated,service_role',tabela);
    execute format('create policy pulse_equipe on public.%I for select to authenticated using (
      agencia_id=(select app.agencia_ativa()) and excluido_em is null and
      (select app.sou_equipe()) and (select app.posso(''clientes.editar'')))',tabela);
    if tabela <> 'pulse_historicos' then
      execute format('create trigger atualizar before update on public.%I for each row execute function app.tocar_atualizado_em()',tabela);
    end if;
    if tabela in ('pulse_grupos','pulse_participantes','pulse_eventos') then
      execute format('create trigger auditar after insert or update on public.%I for each row execute function app.pulse_auditar()',tabela);
    end if;
  end loop;
end $$;
grant insert,update on public.pulse_mensagens,public.pulse_agent_runs to service_role;
grant insert on public.pulse_eventos,public.pulse_participantes to service_role;
grant update(nome) on public.pulse_participantes to service_role;

create function public.pulse_revisar(acao text, dados jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  agencia uuid := app.agencia_ativa();
  alvo uuid := (dados->>'id')::uuid;
  cliente uuid := (dados->>'cliente_id')::uuid;
  responsavel uuid := nullif(dados->>'responsavel_id','')::uuid;
begin
  if auth.uid() is null or agencia is null or not coalesce(app.sou_equipe() and app.posso('clientes.editar'),false) then
    raise exception 'Acesso restrito à equipe de clientes.' using errcode='42501';
  end if;
  if acao='vincular' then
    insert into public.pulse_grupos(agencia_id,cliente_id,nome,jid,sla_minutos)
    select agencia,c.id,trim(dados->>'nome'),trim(dados->>'jid'),(dados->>'sla_minutos')::int
    from public.clientes c where c.id=cliente and c.agencia_id=agencia and c.excluido_em is null;
  elsif acao='grupo' then
    update public.pulse_grupos set ativo=(dados->>'ativo')::boolean,
      inicio=case when not ativo and (dados->>'ativo')::boolean then clock_timestamp() else inicio end,
      sla_minutos=(dados->>'sla_minutos')::int
      where agencia_id=agencia and id=alvo and excluido_em is null;
  elsif acao='papel' then
    update public.pulse_participantes set papel=dados->>'papel'
    where agencia_id=agencia and id=alvo and excluido_em is null;
  elsif acao in ('salvar','confirmar','resolver','descartar') then
    if responsavel is not null and not exists(select 1 from public.membros m join public.cargos c on c.id=m.cargo_id and c.agencia_id=m.agencia_id where m.agencia_id=agencia
      and m.id=responsavel and m.excluido_em is null and m.ativo and c.tipo='equipe') then
      raise exception 'Responsável inválido.';
    end if;
    update public.pulse_eventos set tipo=dados->>'tipo',resumo=trim(dados->>'resumo'),
      responsavel_id=responsavel,prazo=nullif(dados->>'prazo','')::timestamptz,versao=versao+1,
      estado=case acao when 'confirmar' then 'confirmado' when 'resolver' then 'resolvido'
             when 'descartar' then 'descartado' else estado end,
      resolvido_em=case when acao='resolver' then clock_timestamp() else null end
    where agencia_id=agencia and id=alvo and excluido_em is null and versao=(dados->>'versao')::int
      and estado in ('pendente','confirmado') and (acao<>'resolver' or estado='confirmado');
  else
    raise exception 'Ação inválida.';
  end if;
  if not found then raise exception 'Registro indisponível ou alterado. Atualize a página.'; end if;
end $$;
revoke all on function public.pulse_revisar(text,jsonb) from public,anon;
grant execute on function public.pulse_revisar(text,jsonb) to authenticated;

create view public.pulse_equipe with (security_invoker=true) as
select m.id,p.nome from public.membros m join public.pessoas p on p.id=m.pessoa_id
join public.cargos c on c.id=m.cargo_id and c.agencia_id=m.agencia_id
where m.agencia_id=(select app.agencia_ativa()) and m.ativo and m.excluido_em is null
and c.tipo='equipe' and (select app.sou_equipe()) and (select app.posso('clientes.editar'));

create view public.pulse_indicadores with (security_invoker=true) as
with mensagens as not materialized (
  select m.*,p.papel from public.pulse_mensagens m join public.pulse_participantes p on p.id=m.participante_id
), itens as (
  select m.grupo_id,e.tipo,e.estado,e.prazo,e.resolvido_em,m.enviada_em,
    case when e.tipo='pedido' and m.papel in ('cliente','stakeholder') then
    (select min(r.enviada_em) from mensagens r where r.grupo_id=m.grupo_id
       and r.papel in ('cs_vetor','operacao_vetor') and r.enviada_em>m.enviada_em
       and (r.citada_id is null or r.citada_id=m.externa_id)
       and r.tipo not in ('reactionMessage','protocolMessage','secretEncryptedMessage')) end as resposta,
    m.papel in ('cliente','stakeholder') as externo
  from public.pulse_eventos e join mensagens m on m.id=e.mensagem_id
  where e.estado in ('confirmado','resolvido')
)
select g.id,g.cliente_id,g.nome,g.sla_minutos,
 count(*) filter(where i.tipo='pedido' and i.estado='confirmado') abertos,
 count(*) filter(where i.tipo='pedido' and i.estado='confirmado' and i.prazo<now()) vencidos,
 round(avg(extract(epoch from i.resposta-i.enviada_em)/60)) primeira_resposta_min,
 count(*) filter(where i.tipo='pedido' and i.externo and
    coalesce(i.resposta,now())>i.enviada_em+make_interval(mins=>g.sla_minutos)) fora_sla,
 round(avg(extract(epoch from i.resolvido_em-i.enviada_em)/60) filter(where i.tipo='pedido')) resolucao_min,
 count(*) filter(where i.tipo='mudanca_escopo') mudancas_escopo,
 (select max(enviada_em) from mensagens where grupo_id=g.id and papel in ('cliente','stakeholder')) ultimo_cliente,
 (select max(enviada_em) from mensagens where grupo_id=g.id and papel in ('cs_vetor','operacao_vetor')) ultima_vetor,
 (select jsonb_object_agg(papel,n) from (select papel,count(*) n from mensagens where grupo_id=g.id group by papel) p) participacao
from public.pulse_grupos g left join itens i on i.grupo_id=g.id group by g.id;

revoke all on public.pulse_equipe,public.pulse_indicadores from public,anon,authenticated;
grant select on public.pulse_equipe,public.pulse_indicadores to authenticated;

-- A captura usa SELECT FOR SHARE para serializar a pausa com a ingestão.
grant update(atualizado_em) on public.pulse_grupos to service_role;
