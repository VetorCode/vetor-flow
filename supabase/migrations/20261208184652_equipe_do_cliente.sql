-- Vetor Flow · Fase 1 · Equipe do cliente, etapas de produção e devolução
--
-- 1. Cada cliente tem uma EQUIPE: as pessoas da agência que o atendem. Quem não tem
--    a permissão `clientes.ver_todos` só enxerga os clientes em que está vinculado
--    (e tudo que pende deles: contatos, contratos, pedidos, peças, tarefas, arquivos).
-- 2. As tarefas de uma peça nascem já atribuídas à pessoa da equipe do cliente que
--    tem o cargo da etapa (quando há uma só).
-- 3. O fluxo padrão passa a ser Atendimento > Briefing > Conteúdo > Aprovação interna >
--    Design > Aprovação interna > Aprovação do cliente.
-- 4. A aprovação interna pode DEVOLVER a peça para a etapa de trabalho anterior.

-- ---------------------------------------------------------------------------
-- 1. Permissão nova: clientes.ver_todos
-- ---------------------------------------------------------------------------

create or replace function app.chaves_permissao()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'pedidos.criar',
    'pedidos.triar',
    'pecas.mover_status',
    'tarefas.concluir_qualquer',
    'versoes.enviar_cliente',
    'clientes.editar',
    'clientes.ver_todos',
    'contratos.ver',
    'contratos.editar',
    'excedente.autorizar',
    'propostas.editar',
    'faturas.ver',
    'configuracoes.editar',
    'membros.gerenciar',
    'relatorios.ver'
  ]::text[];
$$;

-- Cargos que já existem: dono, gestor, financeiro e somente leitura continuam vendo todos.
alter table public.cargos disable trigger cargos_protecao;
update public.cargos
set permissoes = array_append(permissoes, 'clientes.ver_todos')
where chave in ('dono', 'gestor', 'financeiro', 'somente_leitura')
  and not ('clientes.ver_todos' = any (permissoes));
alter table public.cargos enable trigger cargos_protecao;

-- Agências novas: mesmos cargos de antes, com a permissão nova onde cabe.
create or replace function app.criar_agencia_para(p_pessoa uuid, p_nome text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid;
  v_dono    uuid;
  v_todas   text[] := app.chaves_permissao();
begin
  if not exists (select 1 from public.pessoas where id = p_pessoa) then
    raise exception 'Pessoa não encontrada' using errcode = 'P0002';
  end if;

  perform set_config('app.sistema', 'on', true);

  insert into public.agencias (nome, slug, criado_por)
  values (btrim(p_nome), lower(btrim(p_slug)), p_pessoa)
  returning id into v_agencia;

  insert into public.cargos (agencia_id, nome, tipo, chave, permissoes, criado_por) values
    (v_agencia, 'Dono da agência', 'equipe', 'dono', v_todas, p_pessoa),
    (v_agencia, 'Gestor', 'equipe', 'gestor',
       array['pedidos.criar', 'pedidos.triar', 'pecas.mover_status', 'tarefas.concluir_qualquer',
             'versoes.enviar_cliente', 'clientes.editar', 'clientes.ver_todos', 'contratos.ver',
             'contratos.editar', 'excedente.autorizar', 'propostas.editar', 'faturas.ver',
             'configuracoes.editar', 'relatorios.ver'], p_pessoa),
    (v_agencia, 'Atendimento', 'equipe', 'atendimento',
       array['pedidos.criar', 'pedidos.triar', 'versoes.enviar_cliente', 'clientes.editar',
             'contratos.ver'], p_pessoa),
    (v_agencia, 'Designer', 'equipe', 'designer', '{}', p_pessoa),
    (v_agencia, 'Editor', 'equipe', 'editor', '{}', p_pessoa),
    (v_agencia, 'Redator', 'equipe', 'redator', '{}', p_pessoa),
    (v_agencia, 'Social Media', 'equipe', 'social_media', '{}', p_pessoa),
    (v_agencia, 'Web', 'equipe', 'web', '{}', p_pessoa),
    (v_agencia, 'Tráfego', 'equipe', 'trafego', '{}', p_pessoa),
    (v_agencia, 'Financeiro', 'equipe', 'financeiro',
       array['clientes.ver_todos', 'contratos.ver', 'faturas.ver'], p_pessoa),
    (v_agencia, 'Somente leitura', 'equipe', 'somente_leitura', array['clientes.ver_todos'], p_pessoa),
    (v_agencia, 'Cliente', 'cliente', 'cliente', '{}', p_pessoa);

  select id into v_dono from public.cargos where agencia_id = v_agencia and chave = 'dono';

  insert into public.membros (agencia_id, pessoa_id, cargo_id, criado_por)
  values (v_agencia, p_pessoa, v_dono, p_pessoa);

  perform app.criar_padroes(v_agencia, p_pessoa);

  perform set_config('app.sistema', '', true);
  return v_agencia;
end;
$$;
revoke execute on function app.criar_agencia_para(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Equipe do cliente
-- ---------------------------------------------------------------------------

create table public.cliente_equipe (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  pessoa_id     uuid not null references public.pessoas (id),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create unique index cliente_equipe_unico on public.cliente_equipe (cliente_id, pessoa_id) where excluido_em is null;
create index cliente_equipe_pessoa on public.cliente_equipe (pessoa_id) where excluido_em is null;

create trigger cliente_equipe_atualizado_em before update on public.cliente_equipe
  for each row execute function app.tocar_atualizado_em();
create trigger cliente_equipe_atividade after insert or update on public.cliente_equipe
  for each row execute function app.registrar_atividade();

-- Só pessoa ativa da equipe da agência entra na equipe de um cliente.
create or replace function app.valida_cliente_equipe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.membros m
    join public.cargos c on c.id = m.cargo_id
    where m.agencia_id = new.agencia_id and m.pessoa_id = new.pessoa_id
      and m.ativo and m.excluido_em is null and c.tipo = 'equipe'
  ) then
    raise exception 'A pessoa precisa ser da equipe da agência.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_cliente_equipe() from public, anon, authenticated;
create trigger cliente_equipe_validacao before insert on public.cliente_equipe
  for each row execute function app.valida_cliente_equipe();

-- Clientes que a pessoa logada (equipe) enxerga: todos, se tiver clientes.ver_todos;
-- senão os da sua equipe, os que ela criou e os em que ela é a responsável.
create or replace function app.clientes_da_equipe()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.clientes c
  where c.agencia_id = app.agencia_ativa() and app.posso('clientes.ver_todos')
  union
  select ce.cliente_id
  from public.cliente_equipe ce
  where ce.agencia_id = app.agencia_ativa() and ce.pessoa_id = auth.uid()
    and ce.excluido_em is null and app.sou_equipe()
  union
  select c.id
  from public.clientes c
  join public.membros m on m.agencia_id = c.agencia_id and m.id = c.responsavel_id
  where c.agencia_id = app.agencia_ativa() and m.pessoa_id = auth.uid() and app.sou_equipe();
$$;
revoke execute on function app.clientes_da_equipe() from public, anon;
grant execute on function app.clientes_da_equipe() to authenticated;

-- A pessoa atende este cliente? (ver_todos, equipe do cliente ou responsável.)
create or replace function app.pessoa_atende_cliente(p_pessoa uuid, p_cliente uuid, p_agencia uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.membros m
    join public.cargos c on c.id = m.cargo_id
    where m.agencia_id = p_agencia and m.pessoa_id = p_pessoa and m.ativo and m.excluido_em is null
      and c.tipo = 'equipe' and 'clientes.ver_todos' = any (c.permissoes)
  )
  or exists (
    select 1 from public.cliente_equipe ce
    where ce.agencia_id = p_agencia and ce.cliente_id = p_cliente and ce.pessoa_id = p_pessoa and ce.excluido_em is null
  )
  or exists (
    select 1
    from public.clientes cl
    join public.membros m on m.agencia_id = cl.agencia_id and m.id = cl.responsavel_id
    where cl.agencia_id = p_agencia and cl.id = p_cliente and m.pessoa_id = p_pessoa
  );
$$;
revoke execute on function app.pessoa_atende_cliente(uuid, uuid, uuid) from public, anon, authenticated;

-- Responsável padrão de uma etapa: a única pessoa da equipe do cliente com o cargo.
-- Se houver mais de uma (ou nenhuma), fica sem responsável e qualquer uma delas assume.
create or replace function app.responsavel_padrao(p_cliente uuid, p_cargo uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pessoas uuid[];
begin
  if p_cargo is null then
    return null;
  end if;
  select array_agg(distinct x.pessoa_id) into v_pessoas
  from (
    select ce.pessoa_id, ce.agencia_id
    from public.cliente_equipe ce
    where ce.cliente_id = p_cliente and ce.excluido_em is null
    union
    select m2.pessoa_id, cl.agencia_id
    from public.clientes cl
    join public.membros m2 on m2.agencia_id = cl.agencia_id and m2.id = cl.responsavel_id
    where cl.id = p_cliente
  ) x
  join public.membros m on m.agencia_id = x.agencia_id and m.pessoa_id = x.pessoa_id
  where m.ativo and m.excluido_em is null and m.cargo_id = p_cargo;
  if cardinality(v_pessoas) = 1 then
    return v_pessoas[1];
  end if;
  return null;
end;
$$;
revoke execute on function app.responsavel_padrao(uuid, uuid) from public, anon, authenticated;

-- Quem cria um cliente sem ver todos entra na equipe dele.
create or replace function app.vincular_criador_cliente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.criado_por is not null
     and exists (
       select 1
       from public.membros m
       join public.cargos c on c.id = m.cargo_id
       where m.agencia_id = new.agencia_id and m.pessoa_id = new.criado_por
         and m.ativo and m.excluido_em is null and c.tipo = 'equipe'
         and not ('clientes.ver_todos' = any (c.permissoes))
     ) then
    insert into public.cliente_equipe (agencia_id, cliente_id, pessoa_id, criado_por)
    values (new.agencia_id, new.id, new.criado_por, new.criado_por)
    on conflict (cliente_id, pessoa_id) where excluido_em is null do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function app.vincular_criador_cliente() from public, anon, authenticated;
create trigger clientes_vincular_criador after insert on public.clientes
  for each row execute function app.vincular_criador_cliente();

alter table public.cliente_equipe enable row level security;
revoke all on public.cliente_equipe from anon, authenticated;
grant select on public.cliente_equipe to authenticated;
grant insert (agencia_id, cliente_id, pessoa_id) on public.cliente_equipe to authenticated;
grant update (excluido_em) on public.cliente_equipe to authenticated;

create policy cliente_equipe_ver on public.cliente_equipe for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy cliente_equipe_criar on public.cliente_equipe for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy cliente_equipe_editar on public.cliente_equipe for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );

-- Quem já cuidava de um cliente (responsável) continua vendo: o vínculo é derivado.

-- ---------------------------------------------------------------------------
-- 3. Peças e tarefas passam a guardar o cliente (para o RLS e para filtrar)
-- ---------------------------------------------------------------------------

alter table public.pecas   add column cliente_id uuid;
alter table public.tarefas add column cliente_id uuid;

update public.pecas p set cliente_id = pd.cliente_id
from public.pedidos pd where pd.id = p.pedido_id and pd.agencia_id = p.agencia_id;
update public.tarefas t set cliente_id = p.cliente_id
from public.pecas p where p.id = t.peca_id and p.agencia_id = t.agencia_id;

alter table public.pecas   alter column cliente_id set not null;
alter table public.tarefas alter column cliente_id set not null;
alter table public.pecas   add foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id);
alter table public.tarefas add foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id);
create index pecas_cliente   on public.pecas (cliente_id);
create index tarefas_cliente on public.tarefas (cliente_id);

-- Devolução na aprovação interna
alter table public.tarefas
  add column motivo_devolucao text,
  add column devolucoes integer not null default 0 check (devolucoes >= 0);

-- ---------------------------------------------------------------------------
-- 4. Políticas: a equipe só enxerga o que é dos seus clientes
-- ---------------------------------------------------------------------------

-- clientes
drop policy clientes_ver on public.clientes;
create policy clientes_ver on public.clientes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (id in (select app.clientes_da_equipe()) or criado_por = (select auth.uid())))
      or id in (select app.meus_clientes())
    )
  );
drop policy clientes_editar on public.clientes;
create policy clientes_editar on public.clientes for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- contatos
drop policy contatos_ver on public.contatos;
create policy contatos_ver on public.contatos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy contatos_criar on public.contatos;
create policy contatos_criar on public.contatos for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy contatos_editar on public.contatos;
create policy contatos_editar on public.contatos for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- acessos ao portal
drop policy acessos_cliente_ver on public.acessos_cliente;
create policy acessos_cliente_ver on public.acessos_cliente for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or pessoa_id = (select auth.uid())
    )
  );
drop policy acessos_cliente_criar on public.acessos_cliente;
create policy acessos_cliente_criar on public.acessos_cliente for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy acessos_cliente_editar on public.acessos_cliente;
create policy acessos_cliente_editar on public.acessos_cliente for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- marca
drop policy cliente_marca_ver on public.cliente_marca;
create policy cliente_marca_ver on public.cliente_marca for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes())
    )
  );
drop policy cliente_marca_editar on public.cliente_marca;
create policy cliente_marca_editar on public.cliente_marca for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- arquivos do cliente
drop policy arquivos_cliente_ver on public.arquivos_cliente;
create policy arquivos_cliente_ver on public.arquivos_cliente for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes())
    )
  );
drop policy arquivos_cliente_criar on public.arquivos_cliente;
create policy arquivos_cliente_criar on public.arquivos_cliente for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy arquivos_cliente_editar on public.arquivos_cliente;
create policy arquivos_cliente_editar on public.arquivos_cliente for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- arquivos no storage: a pasta clientes/<id> segue o cliente
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and ((storage.foldername(name))[2] <> 'clientes'
             or (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c)))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
    )
  );
drop policy arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (select app.sou_equipe())
    and (
      (storage.foldername(name))[2] <> 'clientes'
      or ((select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );

-- contratos, itens e consumos (além de contratos.ver/editar, só dos clientes da equipe)
drop policy contratos_ver on public.contratos;
create policy contratos_ver on public.contratos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver'))
        and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes_contrato())
    )
  );
drop policy contratos_criar on public.contratos;
create policy contratos_criar on public.contratos for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy contratos_editar on public.contratos;
create policy contratos_editar on public.contratos for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));

drop policy contrato_itens_ver on public.contrato_itens;
create policy contrato_itens_ver on public.contrato_itens for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver'))
        and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe())))
      or contrato_id in (
        select c.id from public.contratos c where c.cliente_id in (select app.meus_clientes_contrato())
      )
    )
  );
drop policy contrato_itens_criar on public.contrato_itens;
create policy contrato_itens_criar on public.contrato_itens for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe()))
  );
drop policy contrato_itens_editar on public.contrato_itens;
create policy contrato_itens_editar on public.contrato_itens for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe()))
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));

drop policy consumos_ver on public.consumos;
create policy consumos_ver on public.consumos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver'))
        and contrato_item_id in (
          select i.id from public.contrato_itens i
          join public.contratos c on c.agencia_id = i.agencia_id and c.id = i.contrato_id
          where c.cliente_id in (select app.clientes_da_equipe())))
      or contrato_item_id in (
        select i.id from public.contrato_itens i
        join public.contratos c on c.agencia_id = i.agencia_id and c.id = i.contrato_id
        where c.cliente_id in (select app.meus_clientes_contrato())
      )
    )
  );

-- pedidos, peças e tarefas
drop policy pedidos_ver on public.pedidos;
create policy pedidos_ver on public.pedidos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes())
    )
  );
drop policy pedidos_criar on public.pedidos;
create policy pedidos_criar on public.pedidos for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.criar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
drop policy pedidos_editar on public.pedidos;
create policy pedidos_editar on public.pedidos for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

drop policy pecas_ver on public.pecas;
create policy pecas_ver on public.pecas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or (
        status in ('aprovacao_cliente', 'em_ajuste', 'aprovada', 'publicada', 'concluida')
        and cliente_id in (select app.meus_clientes())
      )
    )
  );
drop policy pecas_editar on public.pecas;
create policy pecas_editar on public.pecas for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

drop policy tarefas_ver on public.tarefas;
create policy tarefas_ver on public.tarefas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );

-- ---------------------------------------------------------------------------
-- 5. Responsável da tarefa: precisa atender o cliente
-- ---------------------------------------------------------------------------

create or replace function app.valida_responsavel_tarefa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
begin
  if new.pessoa_id is null then
    return new;
  end if;
  select c.id as cargo_id, c.tipo, c.nome, c.permissoes into m
  from public.membros mb
  join public.cargos c on c.id = mb.cargo_id
  where mb.agencia_id = new.agencia_id and mb.pessoa_id = new.pessoa_id and mb.ativo and mb.excluido_em is null;
  if not found or m.tipo <> 'equipe' then
    raise exception 'O responsável precisa ser da equipe da agência.' using errcode = '23514';
  end if;
  if new.tipo = 'aprovacao_cliente' then
    raise exception 'A aprovação do cliente não tem responsável da equipe.' using errcode = '23514';
  end if;
  if m.cargo_id is distinct from new.cargo_id and not ('tarefas.concluir_qualquer' = any (m.permissoes)) then
    raise exception 'Essa pessoa não tem o cargo desta tarefa.' using errcode = '23514';
  end if;
  if not app.pessoa_atende_cliente(new.pessoa_id, new.cliente_id, new.agencia_id) then
    raise exception 'Essa pessoa não está na equipe deste cliente.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_responsavel_tarefa() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Tarefas da peça já atribuídas pela equipe do cliente
-- ---------------------------------------------------------------------------

create or replace function app.criar_tarefas_da_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca    public.pecas;
  v_titulos text[];
  v_tipos   text[];
  v_cargos  uuid[];
  v_pos     boolean[];
  v_dias    integer[];
  v_prazos  date[];
  n         integer;
  i         integer;
  v_d       date;
begin
  select * into v_peca from public.pecas where id = p_peca;

  select array_agg(s.titulo order by s.o), array_agg(s.tipo order by s.o), array_agg(s.cargo_id order by s.o),
         array_agg(s.pos_publicacao order by s.o), array_agg(s.dias order by s.o)
    into v_titulos, v_tipos, v_cargos, v_pos, v_dias
  from (
    select row_number() over (order by ft.pos_publicacao, ft.ordem, ft.criado_em, ft.id) as o,
           ft.titulo, ft.tipo, ft.cargo_id, ft.pos_publicacao, ft.dias
    from public.formato_tarefas ft
    where ft.formato_id = v_peca.formato_id and ft.agencia_id = v_peca.agencia_id and ft.excluido_em is null
  ) s;

  n := coalesce(cardinality(v_titulos), 0);
  if n = 0 then
    return;
  end if;
  v_prazos := array_fill(null::date, array[n]);

  if v_peca.data_publicacao is not null then
    v_d := v_peca.data_publicacao;
    for i in reverse n..1 loop
      if not v_pos[i] then
        v_prazos[i] := v_d;
        v_d := app.somar_dias_uteis(v_d, -v_dias[i]);
      end if;
    end loop;
    v_d := v_peca.data_publicacao;
  else
    v_d := app.hoje();
    for i in 1..n loop
      if not v_pos[i] then
        v_d := app.somar_dias_uteis(v_d, v_dias[i]);
        v_prazos[i] := v_d;
      end if;
    end loop;
  end if;
  for i in 1..n loop
    if v_pos[i] then
      v_d := app.somar_dias_uteis(v_d, v_dias[i]);
      v_prazos[i] := v_d;
    end if;
  end loop;

  for i in 1..n loop
    insert into public.tarefas
      (agencia_id, cliente_id, peca_id, ordem, titulo, tipo, cargo_id, pessoa_id, pos_publicacao, prazo, status, iniciada_em)
    values (v_peca.agencia_id, v_peca.cliente_id, v_peca.id, i, v_titulos[i], v_tipos[i], v_cargos[i],
            case when v_tipos[i] = 'aprovacao_cliente' then null else app.responsavel_padrao(v_peca.cliente_id, v_cargos[i]) end,
            v_pos[i], v_prazos[i],
            case when i = 1 then 'em_andamento' else 'pendente' end,
            case when i = 1 then now() end);
  end loop;
end;
$$;
revoke execute on function app.criar_tarefas_da_peca(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Triagem: só de cliente da equipe; peças guardam o cliente
-- ---------------------------------------------------------------------------

create or replace function public.triar_pedido(p_pedido uuid, p_contrato uuid, p_pecas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_pedido  public.pedidos;
  v_contrato public.contratos;
  e         jsonb;
  v_formato public.formatos;
  v_item    public.contrato_itens;
  v_qtd     integer;
  v_data    date;
  v_comp    text;
  v_titulo  text;
  v_peca    uuid;
  v_saldo   record;
  v_total   integer := 0;
  v_msg     text;
  n         integer;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para triar pedidos.' using errcode = '42501';
  end if;

  select * into v_pedido from public.pedidos
  where id = p_pedido and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_pedido.estado <> 'triagem' then
    raise exception 'Este pedido já foi triado.' using errcode = 'P0001';
  end if;

  select * into v_contrato from public.contratos
  where id = p_contrato and agencia_id = v_agencia and cliente_id = v_pedido.cliente_id and excluido_em is null;
  if not found then
    raise exception 'Contrato inválido para este cliente.' using errcode = 'P0002';
  end if;
  if v_contrato.status <> 'ativo' then
    raise exception 'O contrato precisa estar Ativo para receber pedidos.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_pecas) <> 'array' or jsonb_array_length(p_pecas) not between 1 and 100 then
    raise exception 'Defina de 1 a 100 linhas de peças.' using errcode = '22023';
  end if;

  for e in select * from jsonb_array_elements(p_pecas) loop
    v_qtd := coalesce((e ->> 'quantidade')::integer, 1);
    if v_qtd not between 1 and 50 then
      raise exception 'Quantidade por linha: de 1 a 50.' using errcode = '22023';
    end if;
    v_data := nullif(e ->> 'data_publicacao', '')::date;

    select * into v_formato from public.formatos
    where id = (e ->> 'formato_id')::uuid and agencia_id = v_agencia and excluido_em is null and ativo;
    if not found then
      raise exception 'Formato não encontrado ou inativo.' using errcode = 'P0002';
    end if;

    select * into v_item from public.contrato_itens
    where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and formato_id = v_formato.id
    order by criado_em limit 1;
    if not found then
      select * into v_item from public.contrato_itens
      where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and servico_id = v_formato.servico_id
      order by criado_em limit 1;
    end if;
    if not found then
      raise exception 'O contrato não tem franquia para "%".', v_formato.nome using errcode = 'P0001';
    end if;

    perform 1 from public.contrato_itens where id = v_item.id for update;

    v_comp := coalesce(to_char(v_data, 'YYYY-MM'), v_pedido.mes_referencia, to_char(app.hoje(), 'YYYY-MM'));

    for n in 1..v_qtd loop
      v_titulo := coalesce(nullif(btrim(e ->> 'titulo'), ''), v_formato.nome);
      if v_qtd > 1 then
        v_titulo := v_titulo || ' ' || n || '/' || v_qtd;
      end if;

      insert into public.pecas
        (agencia_id, cliente_id, pedido_id, formato_id, contrato_item_id, titulo, plataforma, data_publicacao, competencia)
      values (v_agencia, v_pedido.cliente_id, v_pedido.id, v_formato.id, v_item.id, left(v_titulo, 160),
              nullif(btrim(e ->> 'plataforma'), ''), v_data, v_comp)
      returning id into v_peca;

      insert into public.consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo, quantidade)
      values (v_agencia, v_item.id, v_peca, v_comp, 'reserva', 1);

      select s.excedente, s.excedente_autorizado into v_saldo
      from public.saldo_contrato s
      where s.contrato_item_id = v_item.id
        and s.competencia = case when v_item.periodicidade = 'mensal' then v_comp else 'vigencia' end;

      if v_saldo.excedente > v_saldo.excedente_autorizado then
        v_msg := case v_item.regra_excedente
          when 'bloquear' then format('A franquia de "%s" acabou e o contrato bloqueia excedente.', v_formato.nome)
          when 'gerar_proposta' then format('A franquia de "%s" acabou. Gere uma proposta para o excedente.', v_formato.nome)
          else format('A franquia de "%s" acabou. Peça a autorização do excedente na aba Contratos do cliente e tente de novo.', v_formato.nome)
        end;
        raise exception '%', v_msg using errcode = 'P0001';
      end if;
      if v_saldo.excedente > 0 then
        update public.pecas set excedente = true where id = v_peca;
      end if;

      perform app.criar_tarefas_da_peca(v_peca);
      v_total := v_total + 1;
    end loop;
  end loop;

  update public.pedidos set contrato_id = v_contrato.id, estado = 'em_producao' where id = v_pedido.id;
  return v_total;
end;
$$;
revoke execute on function public.triar_pedido(uuid, uuid, jsonb) from public, anon;
grant execute on function public.triar_pedido(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Concluir e devolver tarefa
-- ---------------------------------------------------------------------------

-- Regra comum: quem pode agir na tarefa em andamento.
create or replace function app.pode_agir_na_tarefa(p_tarefa public.tarefas)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cargo uuid;
begin
  if app.posso('tarefas.concluir_qualquer') then
    return true;
  end if;
  if p_tarefa.tipo = 'aprovacao_cliente' then
    return false;
  end if;
  select m.cargo_id into v_cargo from app.membro_atual() m;
  if p_tarefa.pessoa_id is not null then
    return p_tarefa.pessoa_id = auth.uid();
  end if;
  return v_cargo is not distinct from p_tarefa.cargo_id;
end;
$$;
revoke execute on function app.pode_agir_na_tarefa(public.tarefas) from public, anon, authenticated;

create or replace function public.concluir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_status  text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para concluir tarefas.' using errcode = '42501';
  end if;

  select * into v_t from public.tarefas
  where id = p_tarefa and agencia_id = v_agencia and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  select status into v_status from public.pecas where id = v_t.peca_id;
  if v_status = 'cancelada' then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;
  if v_t.status = 'concluida' then
    raise exception 'Esta tarefa já foi concluída.' using errcode = 'P0001';
  end if;
  if v_t.status <> 'em_andamento' then
    raise exception 'Esta tarefa ainda não começou: conclua as anteriores primeiro.' using errcode = 'P0001';
  end if;

  if v_t.tipo = 'aprovacao_cliente' and not app.posso('tarefas.concluir_qualquer') then
    raise exception 'A aprovação do cliente é feita pelo cliente, no portal.' using errcode = '42501';
  end if;
  if not app.pode_agir_na_tarefa(v_t) then
    if v_t.pessoa_id is not null then
      raise exception 'Esta tarefa está com outra pessoa.' using errcode = '42501';
    end if;
    raise exception 'Só quem tem o cargo desta tarefa (ou a gestão) pode concluí-la.' using errcode = '42501';
  end if;

  update public.tarefas
  set status = 'concluida', concluida_em = now(), motivo_devolucao = null
  where id = v_t.id;

  -- a próxima etapa começa; sem responsável, pega a pessoa da equipe do cliente com o cargo
  update public.tarefas n
  set status = 'em_andamento', iniciada_em = now(),
      pessoa_id = coalesce(n.pessoa_id,
                           case when n.tipo = 'aprovacao_cliente' then null
                                else app.responsavel_padrao(n.cliente_id, n.cargo_id) end)
  where n.id = (
    select x.id from public.tarefas x where x.peca_id = v_t.peca_id and x.status = 'pendente' order by x.ordem limit 1
  );
  perform app.recalcular_peca(v_t.peca_id);
end;
$$;
revoke execute on function public.concluir_tarefa(uuid) from public, anon;
grant execute on function public.concluir_tarefa(uuid) to authenticated;

-- Devolver: a aprovação interna manda a peça de volta para a etapa de trabalho anterior.
create or replace function public.devolver_tarefa(p_tarefa uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_alvo    public.tarefas;
  v_status  text;
  v_motivo  text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para devolver tarefas.' using errcode = '42501';
  end if;
  if length(v_motivo) < 3 or length(v_motivo) > 500 then
    raise exception 'Explique o motivo da devolução (de 3 a 500 caracteres).' using errcode = '22023';
  end if;

  select * into v_t from public.tarefas
  where id = p_tarefa and agencia_id = v_agencia and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  select status into v_status from public.pecas where id = v_t.peca_id;
  if v_status = 'cancelada' then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;
  if v_t.tipo <> 'aprovacao_interna' then
    raise exception 'Só uma aprovação interna pode devolver a peça.' using errcode = 'P0001';
  end if;
  if v_t.status <> 'em_andamento' then
    raise exception 'Esta etapa não está em andamento.' using errcode = 'P0001';
  end if;
  if not app.pode_agir_na_tarefa(v_t) then
    raise exception 'Só quem tem o cargo desta etapa (ou a gestão) pode devolver.' using errcode = '42501';
  end if;

  select * into v_alvo from public.tarefas
  where peca_id = v_t.peca_id and ordem < v_t.ordem and tipo = 'trabalho' and not pos_publicacao
  order by ordem desc limit 1;
  if not found then
    raise exception 'Não há etapa anterior para devolver.' using errcode = 'P0001';
  end if;

  -- etapas entre a de trabalho e esta voltam a aguardar
  update public.tarefas
  set status = 'pendente', concluida_em = null, iniciada_em = null
  where peca_id = v_t.peca_id and ordem > v_alvo.ordem and ordem <= v_t.ordem;

  update public.tarefas
  set status = 'em_andamento', concluida_em = null, iniciada_em = now(),
      motivo_devolucao = v_motivo, devolucoes = devolucoes + 1,
      pessoa_id = coalesce(pessoa_id, app.responsavel_padrao(cliente_id, cargo_id))
  where id = v_alvo.id;

  perform app.recalcular_peca(v_t.peca_id);
end;
$$;
revoke execute on function public.devolver_tarefa(uuid, text) from public, anon;
grant execute on function public.devolver_tarefa(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Atribuir, cancelar peça e cancelar pedido: só de clientes da equipe
-- ---------------------------------------------------------------------------

create or replace function public.atribuir_tarefa(p_tarefa uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_status  text;
begin
  if auth.uid() is null or v_agencia is null or not (app.posso('pedidos.triar') or app.posso('tarefas.concluir_qualquer')) then
    raise exception 'Sem permissão para atribuir tarefas.' using errcode = '42501';
  end if;
  select status into v_status from public.tarefas
  where id = p_tarefa and agencia_id = v_agencia and cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  if v_status not in ('pendente', 'em_andamento') then
    raise exception 'Esta tarefa não está mais aberta.' using errcode = 'P0001';
  end if;
  update public.tarefas set pessoa_id = p_pessoa where id = p_tarefa; -- o gatilho valida a pessoa
end;
$$;
revoke execute on function public.atribuir_tarefa(uuid, uuid) from public, anon;
grant execute on function public.atribuir_tarefa(uuid, uuid) to authenticated;

create or replace function public.cancelar_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
begin
  if auth.uid() is null or v_agencia is null or not (app.posso('pedidos.triar') or app.posso('pecas.mover_status')) then
    raise exception 'Sem permissão para cancelar peças.' using errcode = '42501';
  end if;
  select * into v_peca from public.pecas
  where id = p_peca and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status = 'cancelada' then
    raise exception 'Esta peça já foi cancelada.' using errcode = 'P0001';
  end if;
  if v_peca.status = 'concluida' and not app.posso('pecas.mover_status') then
    raise exception 'Peça concluída só a gestão cancela (o consumo é estornado).' using errcode = '42501';
  end if;
  perform app.cancelar_peca_interna(p_peca);
  perform app.recalcular_pedido(v_peca.pedido_id);
end;
$$;
revoke execute on function public.cancelar_peca(uuid) from public, anon;
grant execute on function public.cancelar_peca(uuid) to authenticated;

create or replace function public.cancelar_pedido(p_pedido uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_pedido  public.pedidos;
  r         record;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para cancelar pedidos.' using errcode = '42501';
  end if;
  select * into v_pedido from public.pedidos
  where id = p_pedido and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_pedido.estado in ('concluido', 'cancelado') then
    raise exception 'Este pedido já está encerrado.' using errcode = 'P0001';
  end if;
  for r in select id from public.pecas where pedido_id = p_pedido and status not in ('concluida', 'cancelada') loop
    perform app.cancelar_peca_interna(r.id);
  end loop;
  update public.pedidos set estado = case
      when exists (select 1 from public.pecas where pedido_id = p_pedido and status = 'concluida') then 'concluido'
      else 'cancelado'
    end
  where id = p_pedido;
end;
$$;
revoke execute on function public.cancelar_pedido(uuid) from public, anon;
grant execute on function public.cancelar_pedido(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Fluxo padrão das etapas
-- ---------------------------------------------------------------------------
-- Atendimento > Briefing > Conteúdo > Aprovação interna > Design > Aprovação interna >
-- Aprovação do cliente (e o que vem depois, como agendamento ou publicação).
-- tarefa: [titulo, chave do cargo (ou null), dias, tipo, pos_publicacao]

create or replace function app.padrao_agencia()
returns jsonb
language sql
immutable
set search_path = ''
as $j$ select $p$[
 {"servico": "Social media", "formatos": [
  {"nome": "Post de feed", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 2, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Agendamento", "social_media", 1, "trabalho", false]]},
  {"nome": "Carrossel", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 3, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Agendamento", "social_media", 1, "trabalho", false]]},
  {"nome": "Stories", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 1, "aprovacao_cliente", false],
   ["Agendamento", "social_media", 1, "trabalho", false]]},
  {"nome": "Reels", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 2, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Edição", "editor", 3, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Publicação", "social_media", 1, "trabalho", false]]}]},
 {"servico": "Design", "formatos": [
  {"nome": "Peça de design", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 3, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Fechamento de arquivo", "designer", 1, "trabalho", false]]}]},
 {"servico": "Tráfego pago", "formatos": [
  {"nome": "Criativo de anúncio", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 1, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 2, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Subir campanha", "trafego", 1, "trabalho", false],
   ["Relatório de resultados", "trafego", 7, "trabalho", true]]}]},
 {"servico": "Motion", "formatos": [
  {"nome": "Motion", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false],
   ["Briefing", "atendimento", 1, "trabalho", false],
   ["Conteúdo", "redator", 2, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Design", "designer", 2, "trabalho", false],
   ["Animação", "editor", 5, "trabalho", false],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
   ["Finalização", "editor", 1, "trabalho", false]]}]}
]$p$::jsonb; $j$;
revoke execute on function app.padrao_agencia() from public, anon, authenticated;

create or replace function app.criar_padroes(p_agencia uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unidade uuid;
  v_servico uuid;
  v_formato uuid;
  s jsonb; f jsonb; t jsonb;
  i int; j int; k int;
begin
  perform set_config('app.sistema', 'on', true);

  insert into public.unidades (agencia_id, nome, cor, criado_por)
  values (p_agencia, 'Agência', '#0E7C74', p_pessoa)
  on conflict (agencia_id, nome) do update set nome = excluded.nome
  returning id into v_unidade;

  i := 0;
  for s in select * from jsonb_array_elements(app.padrao_agencia()) loop
    i := i + 1;
    insert into public.servicos (agencia_id, unidade_id, nome, medida, ordem, criado_por)
    values (p_agencia, v_unidade, s ->> 'servico', 'peca', i, p_pessoa)
    returning id into v_servico;

    j := 0;
    for f in select * from jsonb_array_elements(s -> 'formatos') loop
      j := j + 1;
      insert into public.formatos (agencia_id, servico_id, nome, ordem, criado_por)
      values (p_agencia, v_servico, f ->> 'nome', j, p_pessoa)
      returning id into v_formato;

      k := 0;
      for t in select * from jsonb_array_elements(f -> 'tarefas') loop
        k := k + 1;
        insert into public.formato_tarefas
          (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, criado_por)
        values (
          p_agencia, v_formato, k, t ->> 0,
          (select id from public.cargos where agencia_id = p_agencia and chave = t ->> 1),
          (t ->> 2)::int, t ->> 3, (t ->> 4)::boolean, p_pessoa);
      end loop;
    end loop;
  end loop;

  perform set_config('app.sistema', '', true);
end;
$$;
revoke execute on function app.criar_padroes(uuid, uuid) from public, anon, authenticated;

-- Agências que ainda têm o fluxo antigo de fábrica (sem nenhuma edição) passam ao novo.
-- Formato que a agência já mexeu fica como está.
do $$
declare
  a        record;
  s        jsonb;
  f        jsonb;
  t        jsonb;
  k        int;
  v_id     uuid;
  v_atual  text;
  v_antigo jsonb := $a$ {
    "Post de feed": "Texto|Arte|Revisão interna|Aprovação do cliente|Agendamento",
    "Carrossel": "Texto|Arte dos cards|Revisão interna|Aprovação do cliente|Agendamento",
    "Stories": "Texto|Arte|Revisão interna|Aprovação do cliente|Agendamento",
    "Reels": "Roteiro|Edição|Revisão interna|Aprovação do cliente|Publicação",
    "Peça de design": "Briefing interno|Arte|Revisão interna|Aprovação do cliente|Fechamento de arquivo",
    "Criativo de anúncio": "Texto|Criativo|Revisão interna|Aprovação do cliente|Subir campanha|Relatório de resultados",
    "Motion": "Roteiro|Storyboard|Animação|Revisão interna|Aprovação do cliente|Finalização"
  } $a$::jsonb;
begin
  for a in select id, criado_por from public.agencias where excluido_em is null loop
    for s in select * from jsonb_array_elements(app.padrao_agencia()) loop
      for f in select * from jsonb_array_elements(s -> 'formatos') loop
        select fo.id into v_id from public.formatos fo
        where fo.agencia_id = a.id and lower(fo.nome) = lower(f ->> 'nome') and fo.excluido_em is null
        limit 1;
        continue when v_id is null;

        select string_agg(ft.titulo, '|' order by ft.ordem, ft.criado_em) into v_atual
        from public.formato_tarefas ft
        where ft.formato_id = v_id and ft.excluido_em is null;
        continue when v_atual is distinct from (v_antigo ->> (f ->> 'nome'));

        update public.formato_tarefas set excluido_em = now() where formato_id = v_id and excluido_em is null;
        k := 0;
        for t in select * from jsonb_array_elements(f -> 'tarefas') loop
          k := k + 1;
          insert into public.formato_tarefas
            (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, criado_por)
          values (
            a.id, v_id, k, t ->> 0,
            (select id from public.cargos where agencia_id = a.id and chave = t ->> 1),
            (t ->> 2)::int, t ->> 3, (t ->> 4)::boolean, a.criado_por);
        end loop;
      end loop;
    end loop;
  end loop;
end;
$$;
