-- Painel: configuração (limites de alerta e blocos ligados/desligados) e sinais de risco por cliente.
-- Os sinais são calculados na hora, com as regras de acesso de quem pergunta (security invoker):
-- a equipe só enxerga os clientes que atende; o cliente do portal não recebe nada.

create table public.painel_configuracoes (
  id                    uuid primary key default gen_random_uuid(),
  agencia_id            uuid not null unique references public.agencias (id) on delete cascade,
  limite_refacoes       smallint not null default 3 check (limite_refacoes between 1 and 20),
  dias_triagem_parada   smallint not null default 2 check (dias_triagem_parada between 1 and 30),
  dias_aprovacao_parada smallint not null default 3 check (dias_aprovacao_parada between 1 and 30),
  atrasos_criticos      smallint not null default 3 check (atrasos_criticos between 1 and 50),
  -- {"gestor": {"atencao": true, ...}, "atendimento": {...}, "equipe": {...}}; o que não estiver aqui fica ligado
  blocos                jsonb not null default '{}'::jsonb check (jsonb_typeof(blocos) = 'object'),
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  criado_por            uuid default auth.uid(),
  excluido_em           timestamptz
);

create trigger painel_configuracoes_atualizado_em before update on public.painel_configuracoes
  for each row execute function app.tocar_atualizado_em();

alter table public.painel_configuracoes enable row level security;
revoke all on public.painel_configuracoes from anon, authenticated;
grant select on public.painel_configuracoes to authenticated;
grant insert (agencia_id, limite_refacoes, dias_triagem_parada, dias_aprovacao_parada, atrasos_criticos, blocos)
  on public.painel_configuracoes to authenticated;
grant update (limite_refacoes, dias_triagem_parada, dias_aprovacao_parada, atrasos_criticos, blocos)
  on public.painel_configuracoes to authenticated;

create policy painel_configuracoes_ver on public.painel_configuracoes for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));
create policy painel_configuracoes_criar on public.painel_configuracoes for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));
create policy painel_configuracoes_editar on public.painel_configuracoes for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

-- gravidade: 1 atenção, 2 alerta, 3 crítico
create or replace function public.sinais_dos_clientes()
returns table (cliente_id uuid, cliente text, codigo text, gravidade smallint, quantidade integer, detalhe text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_ag    uuid := app.agencia_ativa();
  v_hoje  date := app.hoje();
  v_ref   integer := 3;
  v_tri   integer := 2;
  v_apr   integer := 3;
  v_crit  integer := 3;
begin
  if not app.sou_equipe() then
    return;
  end if;

  select pc.limite_refacoes, pc.dias_triagem_parada, pc.dias_aprovacao_parada, pc.atrasos_criticos
    into v_ref, v_tri, v_apr, v_crit
  from public.painel_configuracoes pc
  where pc.agencia_id = v_ag and pc.excluido_em is null;
  v_ref := coalesce(v_ref, 3); v_tri := coalesce(v_tri, 2); v_apr := coalesce(v_apr, 3); v_crit := coalesce(v_crit, 3);

  return query
  -- refações: peças que já passaram do limite de rodadas de ajuste
  select cl.id, cl.nome, 'refacao'::text,
         (case when max(p.rodadas_ajuste_usadas) >= v_ref + 2 then 3 else 2 end)::smallint,
         count(*)::integer,
         count(*) || case when count(*) = 1 then ' peça com ' else ' peças com ' end || v_ref
           || ' ou mais rodadas de ajuste (a maior tem ' || max(p.rodadas_ajuste_usadas) || ')'
  from public.pecas p
  join public.clientes cl on cl.agencia_id = p.agencia_id and cl.id = p.cliente_id
  where p.agencia_id = v_ag and p.excluido_em is null and cl.excluido_em is null
    and cl.status in ('ativo', 'prospect')
    and p.status <> 'cancelada' and p.rodadas_ajuste_usadas >= v_ref
    and (p.status in ('em_producao', 'revisao_interna', 'aprovacao_cliente', 'em_ajuste') or p.atualizado_em >= now() - interval '30 days')
  group by cl.id, cl.nome

  union all
  -- tarefas da equipe com prazo vencido
  select cl.id, cl.nome, 'atraso'::text,
         (case when count(*) >= v_crit or max(v_hoje - t.prazo) >= 5 then 3 else 2 end)::smallint,
         count(*)::integer,
         count(*) || case when count(*) = 1 then ' tarefa atrasada' else ' tarefas atrasadas' end
           || ', a mais antiga há ' || max(v_hoje - t.prazo) || case when max(v_hoje - t.prazo) = 1 then ' dia' else ' dias' end
  from public.tarefas t
  join public.clientes cl on cl.agencia_id = t.agencia_id and cl.id = t.cliente_id
  where t.agencia_id = v_ag and t.excluido_em is null and cl.excluido_em is null
    and cl.status in ('ativo', 'prospect')
    and t.status in ('pendente', 'em_andamento') and t.tipo <> 'aprovacao_cliente'
    and t.prazo is not null and t.prazo < v_hoje
  group by cl.id, cl.nome

  union all
  -- pedidos em produção com o prazo prometido vencido
  select cl.id, cl.nome, 'pedido_atrasado'::text, 3::smallint, count(*)::integer,
         count(*) || case when count(*) = 1 then ' pedido passou do prazo prometido' else ' pedidos passaram do prazo prometido' end
  from public.pedidos pd
  join public.clientes cl on cl.agencia_id = pd.agencia_id and cl.id = pd.cliente_id
  where pd.agencia_id = v_ag and pd.excluido_em is null and cl.excluido_em is null
    and cl.status in ('ativo', 'prospect')
    and pd.estado = 'em_producao' and pd.prazo_prometido is not null and pd.prazo_prometido < v_hoje
  group by cl.id, cl.nome

  union all
  -- pedidos esperando triagem há mais tempo que o combinado
  select cl.id, cl.nome, 'triagem_parada'::text,
         (case when max(v_hoje - pd.criado_em::date) >= v_tri * 2 then 3 else 2 end)::smallint,
         count(*)::integer,
         count(*) || case when count(*) = 1 then ' pedido espera triagem' else ' pedidos esperam triagem' end
           || ' há ' || max(v_hoje - pd.criado_em::date) || ' dias ou mais'
  from public.pedidos pd
  join public.clientes cl on cl.agencia_id = pd.agencia_id and cl.id = pd.cliente_id
  where pd.agencia_id = v_ag and pd.excluido_em is null and cl.excluido_em is null
    and cl.status in ('ativo', 'prospect')
    and pd.estado = 'triagem' and pd.criado_em::date <= v_hoje - v_tri
  group by cl.id, cl.nome

  union all
  -- aprovações esperando o cliente: risco de prazo e de ruído
  select cl.id, cl.nome, 'cliente_sem_resposta'::text,
         (case when max(v_hoje - t.iniciada_em::date) >= v_apr * 2 then 2 else 1 end)::smallint,
         count(*)::integer,
         count(*) || case when count(*) = 1 then ' aprovação espera o cliente' else ' aprovações esperam o cliente' end
           || ' há ' || max(v_hoje - t.iniciada_em::date) || ' dias ou mais'
  from public.tarefas t
  join public.clientes cl on cl.agencia_id = t.agencia_id and cl.id = t.cliente_id
  where t.agencia_id = v_ag and t.excluido_em is null and cl.excluido_em is null
    and cl.status in ('ativo', 'prospect')
    and t.tipo = 'aprovacao_cliente' and t.status = 'em_andamento'
    and t.iniciada_em is not null and t.iniciada_em::date <= v_hoje - v_apr
  group by cl.id, cl.nome;
end;
$$;

revoke execute on function public.sinais_dos_clientes() from public, anon;
grant execute on function public.sinais_dos_clientes() to authenticated;
