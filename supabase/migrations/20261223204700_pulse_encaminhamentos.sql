-- O escopo de captura é imutável pelas FKs de histórico. Grupos descobertos
-- sem cliente podem receber um destino administrativo sem reescrever mensagens.
alter table public.pulse_grupos add column cliente_pedidos_id uuid,
  add foreign key(agencia_id,cliente_pedidos_id) references public.clientes(agencia_id,id),
  add check(cliente_id is null or cliente_pedidos_id is null);
alter table public.pulse_mensagens add unique(agencia_id,id);

create table public.pulse_encaminhamentos (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias(id),
  mensagem_id uuid not null, pedido_id uuid,
  resumo text not null check(length(btrim(resumo)) between 2 and 560),
  evidencia text not null check(length(btrim(evidencia)) between 1 and 1200),
  prazo timestamptz, confianca numeric not null check(confianca between 0.85 and 1),
  estado text not null default 'aguardando_cliente' check(estado in
    ('aguardando_cliente','pendente','enviando','enviado','incerto','erro')),
  tentativas integer not null default 0, proxima_em timestamptz not null default now(),
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(), excluido_em timestamptz,
  foreign key(agencia_id,mensagem_id) references public.pulse_mensagens(agencia_id,id),
  foreign key(agencia_id,pedido_id) references public.pedidos(agencia_id,id),
  check((pedido_id is null) = (estado='aguardando_cliente')),
  unique(agencia_id,pedido_id)
);
create unique index pulse_encaminhamento_origem on public.pulse_encaminhamentos
  (agencia_id,mensagem_id,md5(btrim(evidencia)));
create index pulse_encaminhamento_fila on public.pulse_encaminhamentos(agencia_id,estado,proxima_em)
  where excluido_em is null and estado in ('pendente','enviando','aguardando_cliente');
alter table public.pulse_encaminhamentos enable row level security;
revoke all on public.pulse_encaminhamentos from public,anon,authenticated,service_role,vetor_pulse_worker;
grant select(id,agencia_id,mensagem_id,resumo,evidencia,estado,criado_em)
  on public.pulse_encaminhamentos to vetor_pulse_worker;
create policy pulse_contexto_encaminhado on public.pulse_encaminhamentos for select to vetor_pulse_worker
  using (agencia_id=(select public.pulse_agencia_origem()) and excluido_em is null
    and exists(select 1 from public.pulse_mensagens m where m.id=mensagem_id));

-- Só o dono das funções pode materializar o pedido. O worker não recebe
-- permissão de escrita em pedidos, contratos, peças ou clientes.
create function app.pulse_materializar(p_id uuid) returns void
language plpgsql set search_path='' as $$
declare origem record; novo uuid;
begin
  select e.*,c.id cliente into origem
  from public.pulse_encaminhamentos e
  join public.pulse_mensagens m on m.id=e.mensagem_id
  join public.pulse_grupos g on g.id=m.grupo_id
  join public.pulse_participantes p on p.id=m.participante_id
  join public.clientes c on c.id=coalesce(g.cliente_id,g.cliente_pedidos_id) and c.agencia_id=e.agencia_id
  where e.id=p_id and e.estado='aguardando_cliente' and e.excluido_em is null
    and g.ativo and g.excluido_em is null and c.status='ativo' and c.excluido_em is null
    and m.excluido_em is null and m.alteracao is null and not m.da_instancia
    and p.papel in ('cliente','stakeholder') and p.excluido_em is null
  for update of e for share of g,c;
  if not found then return; end if;
  insert into public.pedidos(agencia_id,cliente_id,titulo,briefing,prazo_sugerido,prazo_situacao)
    values(origem.agencia_id,origem.cliente,left(origem.resumo,120),
      origem.resumo || E'\n\nSolicitação via WhatsApp\n' || origem.evidencia,
      (origem.prazo at time zone 'America/Sao_Paulo')::date,
      case when origem.prazo is not null then 'aguardando' end)
    returning id into novo;
  update public.pulse_encaminhamentos set pedido_id=novo,estado='pendente',atualizado_em=now()
    where id=p_id;
end $$;
revoke all on function app.pulse_materializar(uuid) from public,anon,authenticated,service_role,vetor_pulse_worker;

create function public.pulse_encaminhar(p_run uuid,p_mensagem uuid,p_resumo text,p_evidencia text,
  p_confianca numeric,p_prazo timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
declare agencia uuid := public.pulse_agencia_origem(); novo uuid;
begin
  perform 1 from public.pulse_agent_runs r
  join public.pulse_mensagens lider on lider.id=r.mensagem_id
  join public.pulse_grupos g on g.id=lider.grupo_id
  join public.pulse_mensagens m on m.grupo_id=g.id
  join public.pulse_participantes p on p.id=m.participante_id
  where r.id=p_run and r.agencia_id=agencia and r.fim is null and r.excluido_em is null
    and r.modelo='codex-pedidos-v1' and lider.estado='processando' and lider.alteracao is null
    and lider.excluido_em is null and g.ativo and g.excluido_em is null
    and m.id=p_mensagem and (m.id=lider.id or m.estado='fila') and not m.da_instancia
    and m.alteracao is null and m.excluido_em is null and p.excluido_em is null
    and p.papel in ('cliente','stakeholder')
    and (strpos(m.texto,p_evidencia)>0 or strpos(m.transcricao,p_evidencia)>0)
  for update of m;
  if not found then raise exception 'Origem de pedido inválida'; end if;
  insert into public.pulse_encaminhamentos(agencia_id,mensagem_id,resumo,evidencia,confianca,prazo)
    values(agencia,p_mensagem,btrim(p_resumo),p_evidencia,p_confianca,p_prazo)
    on conflict do nothing returning id into novo;
  if novo is null then return false; end if;
  perform app.pulse_materializar(novo);
  return true;
end $$;

create function public.pulse_reservar_aviso() returns table(aviso uuid,pedido uuid,numero bigint)
language plpgsql security definer set search_path='' as $$
declare agencia uuid := public.pulse_agencia_origem(); item uuid;
begin
  -- Uma queda após o POST torna o resultado ambíguo. Não repetir às cegas.
  update public.pulse_encaminhamentos set estado='incerto',atualizado_em=now()
    where agencia_id=agencia and estado='enviando' and atualizado_em<now()-interval '2 minutes';
  for item in select e.id from public.pulse_encaminhamentos e
    join public.pulse_mensagens m on m.id=e.mensagem_id
    join public.pulse_grupos g on g.id=m.grupo_id
    join public.clientes c on c.id=coalesce(g.cliente_id,g.cliente_pedidos_id)
    join public.pulse_participantes p on p.id=m.participante_id
    where e.agencia_id=agencia and e.estado='aguardando_cliente' and e.excluido_em is null
      and g.ativo and g.excluido_em is null and c.status='ativo' and c.excluido_em is null
      and m.excluido_em is null and m.alteracao is null and not m.da_instancia
      and p.papel in ('cliente','stakeholder') and p.excluido_em is null
    order by e.criado_em limit 10 for update of e skip locked
  loop perform app.pulse_materializar(item); end loop;
  return query
    with fila as (
      select e.id, p.id destino,p.numero from public.pulse_encaminhamentos e
      join public.pedidos p on p.id=e.pedido_id
      join public.pulse_mensagens m on m.id=e.mensagem_id
      join public.pulse_grupos g on g.id=m.grupo_id
      where e.agencia_id=agencia and e.excluido_em is null and e.estado='pendente'
        and e.proxima_em<=now() and p.excluido_em is null and p.estado<>'cancelado'
        and g.ativo and g.excluido_em is null and p.cliente_id=coalesce(g.cliente_id,g.cliente_pedidos_id)
      order by e.proxima_em,e.id limit 1 for update of e skip locked
    )
    update public.pulse_encaminhamentos e set estado='enviando',tentativas=tentativas+1,atualizado_em=now()
      from fila where e.id=fila.id returning e.id,fila.destino,fila.numero::bigint;
end $$;

create function public.pulse_finalizar_aviso(p_id uuid,p_estado text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.pulse_encaminhamentos set
    estado=case when p_estado='pendente' and tentativas>=3 then 'erro' else p_estado end,
    proxima_em=now()+interval '1 minute'*tentativas,atualizado_em=now()
    where id=p_id and agencia_id=public.pulse_agencia_origem() and estado='enviando'
      and p_estado in ('enviado','incerto','erro','pendente');
  if not found then raise exception 'Aviso inválido'; end if;
end $$;
revoke all on function public.pulse_encaminhar(uuid,uuid,text,text,numeric,timestamptz),
  public.pulse_reservar_aviso(),public.pulse_finalizar_aviso(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.pulse_encaminhar(uuid,uuid,text,text,numeric,timestamptz),
  public.pulse_reservar_aviso(),public.pulse_finalizar_aviso(uuid,text) to vetor_pulse_worker;
