-- Relatórios do cliente: números do mês, envio automático (recorrência) e relatórios gerados.
--
-- Quem vê:
--   * equipe com "Ver relatórios" ou "Editar clientes" (gestor, atendimento, dono), dos clientes que atende;
--   * contato do cliente no portal com "Vê resultados". Franquia e entregáveis só aparecem
--     para quem também tem "Vê contrato e franquia".
-- Os números são calculados no banco. Quando o relatório de um mês é gerado, ele fica
-- guardado como foto (não muda mais), e é essa foto que o cliente e o PDF mostram.

-- ---------------------------------------------------------------- acesso
create function app.meus_clientes_resultados()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select ac.cliente_id
  from public.acessos_cliente ac
  where ac.pessoa_id = auth.uid()
    and ac.agencia_id = app.agencia_ativa()
    and ac.excluido_em is null
    and ac.pode_ver_resultados
    and app.sou_membro();
$$;

create function app.posso_relatorios()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select app.sou_equipe() and (app.posso('relatorios.ver') or app.posso('clientes.editar'));
$$;

revoke execute on function app.meus_clientes_resultados() from public, anon;
revoke execute on function app.posso_relatorios() from public, anon;
grant execute on function app.meus_clientes_resultados() to authenticated, service_role;
grant execute on function app.posso_relatorios() to authenticated, service_role;

-- ---------------------------------------------------------------- recorrência
create table public.relatorios_agendados (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  cliente_id     uuid not null,
  ativo          boolean not null default true,
  dia_do_mes     smallint not null default 1 check (dia_do_mes between 1 and 28),
  pdf_formato    text not null default 'vertical' check (pdf_formato in ('vertical', 'horizontal')),
  avisar_portal  boolean not null default true,
  enviar_email   boolean not null default true,
  emails_extras  text[] not null default '{}' check (cardinality(emails_extras) <= 5),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create unique index relatorios_agendados_cliente
  on public.relatorios_agendados (agencia_id, cliente_id) where excluido_em is null;
create trigger relatorios_agendados_atualizado_em before update on public.relatorios_agendados
  for each row execute function app.tocar_atualizado_em();

alter table public.relatorios_agendados enable row level security;
revoke all on public.relatorios_agendados from anon, authenticated;
grant select on public.relatorios_agendados to authenticated;
grant insert (agencia_id, cliente_id, ativo, dia_do_mes, pdf_formato, avisar_portal, enviar_email, emails_extras)
  on public.relatorios_agendados to authenticated;
grant update (ativo, dia_do_mes, pdf_formato, avisar_portal, enviar_email, emails_extras, excluido_em)
  on public.relatorios_agendados to authenticated;

create policy relatorios_agendados_ver on public.relatorios_agendados for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso_relatorios())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy relatorios_agendados_criar on public.relatorios_agendados for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso_relatorios())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy relatorios_agendados_editar on public.relatorios_agendados for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso_relatorios())
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()));

-- ---------------------------------------------------------------- relatórios gerados
create table public.relatorios_gerados (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias (id) on delete cascade,
  cliente_id      uuid not null,
  competencia     text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  dados           jsonb not null,
  origem          text not null default 'manual' check (origem in ('manual', 'automatico')),
  gerado_em       timestamptz not null default now(),
  gerado_por      uuid,
  email_enviado_em timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid(),
  excluido_em     timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create unique index relatorios_gerados_mes
  on public.relatorios_gerados (agencia_id, cliente_id, competencia) where excluido_em is null;
create trigger relatorios_gerados_atualizado_em before update on public.relatorios_gerados
  for each row execute function app.tocar_atualizado_em();

alter table public.relatorios_gerados enable row level security;
revoke all on public.relatorios_gerados from anon, authenticated;
-- a coluna "dados" não é lida direto: ela passa por relatorio_do_cliente(), que decide o que cada pessoa vê
grant select (id, agencia_id, cliente_id, competencia, origem, gerado_em, email_enviado_em)
  on public.relatorios_gerados to authenticated;

create policy relatorios_gerados_ver on public.relatorios_gerados for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.posso_relatorios()) and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes_resultados())
    )
  );

-- ---------------------------------------------------------------- aviso no portal
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio'));

-- ---------------------------------------------------------------- cálculo
-- Sem verificação de acesso: só as funções abaixo (e o servidor, com a chave de serviço) a chamam.
create function app.calcular_relatorio(p_agencia uuid, p_cliente uuid, p_competencia text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_ini        date := (p_competencia || '-01')::date;
  v_cliente    public.clientes;
  v_totais     jsonb;
  v_aprov_dias numeric;
  v_formatos   jsonb;
  v_marcas     jsonb;
  v_evolucao   jsonb;
  v_franquia   jsonb;
  v_entreg     jsonb;
  v_atrasos    jsonb;
begin
  select * into v_cliente from public.clientes where id = p_cliente and agencia_id = p_agencia;

  select jsonb_build_object(
    'total',              count(*) filter (where p.status <> 'cancelada'),
    'aprovadas',          count(*) filter (where p.status in ('aprovada', 'publicada', 'concluida')),
    'publicadas',         count(*) filter (where p.status in ('publicada', 'concluida')),
    'em_producao',        count(*) filter (where p.status in ('em_producao', 'revisao_interna')),
    'aguardando_cliente', count(*) filter (where p.status = 'aprovacao_cliente'),
    'em_ajuste',          count(*) filter (where p.status = 'em_ajuste'),
    'canceladas',         count(*) filter (where p.status = 'cancelada'),
    'aprovadas_sem_ajuste', count(*) filter (where p.status in ('aprovada', 'publicada', 'concluida')
                                               and p.rodadas_ajuste_usadas = 0),
    'rodadas',            coalesce(sum(p.rodadas_ajuste_usadas) filter (where p.status <> 'cancelada'), 0),
    'pecas_acima_das_rodadas', count(*) filter (where p.status <> 'cancelada'
                                                  and p.rodadas_ajuste_usadas > v_cliente.rodadas_ajuste),
    'excedentes',         count(*) filter (where p.status <> 'cancelada' and p.excedente)
  ) into v_totais
  from public.pecas p
  where p.agencia_id = p_agencia and p.cliente_id = p_cliente
    and p.competencia = p_competencia and p.excluido_em is null;

  -- quanto tempo o cliente levou para responder (aprovar ou pedir ajuste), em dias
  select round((avg(extract(epoch from (t.concluida_em - t.iniciada_em)) / 86400))::numeric, 1)
    into v_aprov_dias
  from public.tarefas t
  where t.agencia_id = p_agencia and t.cliente_id = p_cliente and t.tipo = 'aprovacao_cliente'
    and t.status = 'concluida' and t.excluido_em is null
    and t.iniciada_em is not null and t.concluida_em >= v_ini
    and t.concluida_em < v_ini + interval '1 month';

  select coalesce(jsonb_agg(x order by (x ->> 'total')::int desc, x ->> 'formato'), '[]'::jsonb) into v_formatos
  from (
    select jsonb_build_object(
             'formato', f.nome,
             'total', count(*),
             'aprovadas', count(*) filter (where p.status in ('aprovada', 'publicada', 'concluida'))) as x
    from public.pecas p
    join public.formatos f on f.agencia_id = p.agencia_id and f.id = p.formato_id
    where p.agencia_id = p_agencia and p.cliente_id = p_cliente and p.competencia = p_competencia
      and p.excluido_em is null and p.status <> 'cancelada'
    group by f.nome
    order by count(*) desc, f.nome
    limit 8
  ) q;

  select coalesce(jsonb_agg(x order by (x ->> 'total')::int desc), '[]'::jsonb) into v_marcas
  from (
    select jsonb_build_object('marca', coalesce(m.nome, 'Sem marca'), 'cor', m.cor, 'total', count(*)) as x
    from public.pecas p
    left join public.marcas m on m.agencia_id = p.agencia_id and m.id = p.marca_id
    where p.agencia_id = p_agencia and p.cliente_id = p_cliente and p.competencia = p_competencia
      and p.excluido_em is null and p.status <> 'cancelada'
    group by m.nome, m.cor
  ) q
  where exists (select 1 from public.marcas mm
                where mm.agencia_id = p_agencia and mm.cliente_id = p_cliente and mm.excluido_em is null);

  select coalesce(jsonb_agg(jsonb_build_object(
           'competencia', m.c, 'total', coalesce(x.total, 0), 'aprovadas', coalesce(x.aprovadas, 0))
           order by m.c), '[]'::jsonb) into v_evolucao
  from (select to_char(v_ini - (g || ' months')::interval, 'YYYY-MM') as c from generate_series(0, 5) g) m
  left join (
    select p.competencia,
           count(*) filter (where p.status <> 'cancelada') as total,
           count(*) filter (where p.status in ('aprovada', 'publicada', 'concluida')) as aprovadas
    from public.pecas p
    where p.agencia_id = p_agencia and p.cliente_id = p_cliente and p.excluido_em is null
    group by p.competencia
  ) x on x.competencia = m.c;

  -- franquia dos contratos recorrentes ativos
  select coalesce(jsonb_agg(jsonb_build_object(
           'formato', f.nome, 'marca', mc.nome, 'contratado', s.contratado,
           'usado', s.reservado + s.consumido, 'excedente', s.excedente,
           'percentual', s.percentual) order by f.nome, mc.nome), '[]'::jsonb) into v_franquia
  from public.contrato_itens i
  join public.contratos c on c.agencia_id = i.agencia_id and c.id = i.contrato_id
  join public.formatos f on f.agencia_id = i.agencia_id and f.id = i.formato_id
  left join public.marcas mc on mc.agencia_id = i.agencia_id and mc.id = i.marca_id
  join public.saldo_contrato s on s.contrato_item_id = i.id
    and s.competencia = case when i.periodicidade = 'mensal' then p_competencia else 'vigencia' end
  where i.agencia_id = p_agencia and c.cliente_id = p_cliente and c.tipo = 'recorrente'
    and c.status = 'ativo' and i.excluido_em is null and c.excluido_em is null and s.contratado > 0;

  -- entregáveis dos contratos de projeto
  select coalesce(jsonb_agg(jsonb_build_object(
           'contrato', c.titulo, 'titulo', e.titulo, 'estado', e.estado,
           'prazo', e.prazo, 'entregue_em', e.entregue_em) order by c.criado_em, e.ordem, e.prazo), '[]'::jsonb)
    into v_entreg
  from public.contrato_entregaveis e
  join public.contratos c on c.agencia_id = e.agencia_id and c.id = e.contrato_id
  where e.agencia_id = p_agencia and c.cliente_id = p_cliente and c.tipo = 'projeto'
    and c.status in ('ativo', 'encerrado') and e.excluido_em is null and c.excluido_em is null;

  select jsonb_build_object('dias', coalesce(sum(a.dias), 0), 'vezes', count(a.id)) into v_atrasos
  from public.contrato_atrasos a
  join public.contratos c on c.agencia_id = a.agencia_id and c.id = a.contrato_id
  where a.agencia_id = p_agencia and c.cliente_id = p_cliente and c.tipo = 'projeto'
    and c.status in ('ativo', 'encerrado') and c.excluido_em is null;

  return jsonb_build_object(
    'versao', 1,
    'competencia', p_competencia,
    'cliente', jsonb_build_object('id', v_cliente.id, 'nome', v_cliente.nome,
                                  'rodadas_incluidas', v_cliente.rodadas_ajuste),
    'agencia', (select a.nome from public.agencias a where a.id = p_agencia),
    'gerado_em', now(),
    'totais', coalesce(v_totais, '{}'::jsonb),
    'tempo_resposta_dias', v_aprov_dias,
    'por_formato', v_formatos,
    'por_marca', v_marcas,
    'evolucao', v_evolucao,
    'franquia', v_franquia,
    'entregaveis', v_entreg,
    'atrasos', v_atrasos
  );
end;
$$;
revoke execute on function app.calcular_relatorio(uuid, uuid, text) from public, anon, authenticated;
grant execute on function app.calcular_relatorio(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------- leitura (equipe e portal)
create function public.relatorio_do_cliente(p_cliente uuid, p_competencia text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_equipe  boolean;
  v_dados   jsonb;
begin
  if auth.uid() is null or v_agencia is null then
    raise exception 'Entre no sistema para ver o relatório.' using errcode = '42501';
  end if;
  if p_competencia is null or p_competencia !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Escolha um mês válido (AAAA-MM).' using errcode = '22023';
  end if;

  v_equipe := app.sou_equipe() and app.posso_relatorios()
              and p_cliente in (select app.clientes_da_equipe());
  if not v_equipe and not (not app.sou_equipe() and p_cliente in (select app.meus_clientes_resultados())) then
    raise exception 'Sem acesso a este relatório.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clientes where id = p_cliente and agencia_id = v_agencia and excluido_em is null) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0002';
  end if;

  select g.dados into v_dados from public.relatorios_gerados g
  where g.agencia_id = v_agencia and g.cliente_id = p_cliente and g.competencia = p_competencia
    and g.excluido_em is null;
  if v_dados is null then
    v_dados := app.calcular_relatorio(v_agencia, p_cliente, p_competencia) || jsonb_build_object('fixado', false);
  else
    v_dados := v_dados || jsonb_build_object('fixado', true);
  end if;

  -- no portal, contrato e franquia só para quem pode ver contrato
  if not v_equipe and p_cliente not in (select app.meus_clientes_contrato()) then
    v_dados := v_dados - 'franquia' - 'entregaveis' - 'atrasos';
  end if;
  return v_dados;
end;
$$;
revoke execute on function public.relatorio_do_cliente(uuid, text) from public, anon;
grant execute on function public.relatorio_do_cliente(uuid, text) to authenticated;

-- "Fixar este mês": guarda a foto do relatório (a equipe pode refazer se corrigir algo)
create function public.gerar_relatorio(p_cliente uuid, p_competencia text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.posso_relatorios()
     or p_cliente not in (select app.clientes_da_equipe()) then
    raise exception 'Sem permissão para gerar este relatório.' using errcode = '42501';
  end if;
  if p_competencia is null or p_competencia !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Escolha um mês válido (AAAA-MM).' using errcode = '22023';
  end if;
  if p_competencia > to_char(app.hoje(), 'YYYY-MM') then
    raise exception 'Esse mês ainda não começou.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clientes where id = p_cliente and agencia_id = v_agencia and excluido_em is null) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0002';
  end if;

  insert into public.relatorios_gerados (agencia_id, cliente_id, competencia, dados, origem, gerado_por)
  values (v_agencia, p_cliente, p_competencia, app.calcular_relatorio(v_agencia, p_cliente, p_competencia),
          'manual', auth.uid())
  on conflict (agencia_id, cliente_id, competencia) where excluido_em is null
  do update set dados = excluded.dados, origem = 'manual', gerado_em = now(),
                gerado_por = auth.uid(), email_enviado_em = null
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.gerar_relatorio(uuid, text) from public, anon;
grant execute on function public.gerar_relatorio(uuid, text) to authenticated;

-- ---------------------------------------------------------------- envio automático (só o servidor chama)
-- Quais relatórios do mês anterior já deviam ter saído e ainda não foram gerados.
-- Roda todo dia: se um dia falhar, no seguinte ele recupera.
create function public.relatorios_devidos(p_hoje date)
returns table (agendamento_id uuid, agencia_id uuid, cliente_id uuid, competencia text)
language sql stable security definer
set search_path = ''
as $$
  select a.id, a.agencia_id, a.cliente_id,
         to_char(date_trunc('month', p_hoje) - interval '1 month', 'YYYY-MM')
  from public.relatorios_agendados a
  join public.clientes c on c.agencia_id = a.agencia_id and c.id = a.cliente_id and c.excluido_em is null
  where a.ativo and a.excluido_em is null
    and extract(day from p_hoje) >= a.dia_do_mes
    and not exists (
      select 1 from public.relatorios_gerados g
      where g.agencia_id = a.agencia_id and g.cliente_id = a.cliente_id
        and g.competencia = to_char(date_trunc('month', p_hoje) - interval '1 month', 'YYYY-MM')
        and g.excluido_em is null);
$$;
revoke execute on function public.relatorios_devidos(date) from public, anon, authenticated;
grant execute on function public.relatorios_devidos(date) to service_role;

-- Gera a foto do mês e devolve o id. Mês sem nenhuma peça nem entregável não gera relatório vazio.
create function public.gerar_relatorio_automatico(p_agencia uuid, p_cliente uuid, p_competencia text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_dados jsonb;
  v_id    uuid;
begin
  v_dados := app.calcular_relatorio(p_agencia, p_cliente, p_competencia);
  if coalesce((v_dados -> 'totais' ->> 'total')::int, 0) + coalesce((v_dados -> 'totais' ->> 'canceladas')::int, 0) = 0
     and jsonb_array_length(v_dados -> 'entregaveis') = 0 then
    return null;
  end if;
  insert into public.relatorios_gerados (agencia_id, cliente_id, competencia, dados, origem)
  values (p_agencia, p_cliente, p_competencia, v_dados, 'automatico')
  on conflict (agencia_id, cliente_id, competencia) where excluido_em is null do nothing
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.gerar_relatorio_automatico(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.gerar_relatorio_automatico(uuid, uuid, text) to service_role;
