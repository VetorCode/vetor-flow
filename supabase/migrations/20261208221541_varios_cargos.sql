-- Mais de um cargo por pessoa.
--
-- `membros.cargo_id` continua sendo o cargo principal (o que aparece primeiro e o que vale para
-- convites e para os donos). Os cargos extras ficam em `membros_cargos`. A pessoa passa a ter:
--   * a soma das permissões de todos os cargos;
--   * as etapas de todos os cargos (tarefa sem responsável vale para quem tem o cargo da etapa);
--   * entrada como candidata a responsável por qualquer um deles.
-- Regras: o extra é do mesmo tipo do principal (equipe com equipe, cliente com cliente), não é
-- "dono", não repete o principal, e ninguém altera o próprio vínculo.

create table public.membros_cargos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  membro_id     uuid not null,
  cargo_id      uuid not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, membro_id) references public.membros (agencia_id, id),
  foreign key (agencia_id, cargo_id) references public.cargos (agencia_id, id)
);
create unique index membros_cargos_unico on public.membros_cargos (membro_id, cargo_id) where excluido_em is null;
create index membros_cargos_membro on public.membros_cargos (membro_id) where excluido_em is null;

create trigger membros_cargos_atualizado_em before update on public.membros_cargos
  for each row execute function app.tocar_atualizado_em();
create trigger membros_cargos_atividade after insert or update on public.membros_cargos
  for each row execute function app.registrar_atividade();

-- Cargos de um membro: o principal e os extras.
create or replace function app.cargos_do_membro(p_membro uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.cargo_id from public.membros m where m.id = p_membro
  union
  select mc.cargo_id from public.membros_cargos mc where mc.membro_id = p_membro and mc.excluido_em is null;
$$;
revoke execute on function app.cargos_do_membro(uuid) from public, anon, authenticated;

create or replace function app.membro_tem_cargo(p_membro uuid, p_cargo uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_cargo is not null and exists (select 1 from app.cargos_do_membro(p_membro) c where c = p_cargo);
$$;
revoke execute on function app.membro_tem_cargo(uuid, uuid) from public, anon, authenticated;

-- Cargos da pessoa logada na agência ativa.
create or replace function app.meus_cargos()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select app.cargos_do_membro(m.membro_id) from app.membro_atual() m;
$$;
revoke execute on function app.meus_cargos() from public, anon, authenticated;

-- Todos os cargos da pessoa logada, em qualquer agência (a política de leitura dos cargos usa).
create or replace function app.meus_cargos_todos()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.cargo_id from public.membros m where m.pessoa_id = auth.uid()
  union
  select mc.cargo_id
  from public.membros_cargos mc
  join public.membros m on m.id = mc.membro_id
  where m.pessoa_id = auth.uid() and mc.excluido_em is null;
$$;
revoke execute on function app.meus_cargos_todos() from public, anon;
grant execute on function app.meus_cargos_todos() to authenticated;

drop policy cargos_ver on public.cargos;
create policy cargos_ver on public.cargos for select to authenticated
  using (
    (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()))
    or id in (select app.meus_cargos_todos())
  );

-- Vínculo ativo: cargo principal (tipo e chave) e a soma das permissões de todos os cargos.
create or replace function app.membro_atual()
returns table (membro_id uuid, cargo_id uuid, tipo text, chave text, permissoes text[])
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, c.id, c.tipo, c.chave,
         array(
           select distinct p from (
             select unnest(c.permissoes) as p
             union all
             select unnest(c2.permissoes)
             from public.membros_cargos mc
             join public.cargos c2 on c2.id = mc.cargo_id
             where mc.membro_id = m.id and mc.excluido_em is null
           ) x
         )
  from public.membros m
  join public.cargos c on c.id = m.cargo_id
  join public.agencias a on a.id = m.agencia_id
  where m.pessoa_id = auth.uid()
    and m.agencia_id = app.agencia_ativa()
    and m.ativo
    and m.excluido_em is null
    and a.status = 'ativa'
    and a.excluido_em is null;
$$;

-- Regras do cargo extra
create or replace function app.protege_membros_cargos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membro public.membros;
  v_cargo  public.cargos;
  v_princ  public.cargos;
begin
  select * into v_membro from public.membros where id = new.membro_id;
  if auth.uid() is not null and v_membro.pessoa_id = auth.uid() then
    raise exception 'Você não pode alterar o próprio vínculo com a agência' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.excluido_em is not null then
    return new;
  end if;
  select * into v_cargo from public.cargos where id = new.cargo_id;
  select * into v_princ from public.cargos where id = v_membro.cargo_id;
  if v_cargo.chave = 'dono' then
    raise exception 'O cargo Dono da agência não pode ser extra.' using errcode = '23514';
  end if;
  if v_cargo.tipo <> v_princ.tipo then
    raise exception 'O cargo extra precisa ser do mesmo tipo do cargo principal.' using errcode = '23514';
  end if;
  if new.cargo_id = v_membro.cargo_id then
    raise exception 'Esse já é o cargo principal da pessoa.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.protege_membros_cargos() from public, anon, authenticated;
create trigger membros_cargos_protecao before insert or update on public.membros_cargos
  for each row execute function app.protege_membros_cargos();

-- Trocou o cargo principal: sai o extra repetido ou de outro tipo.
create or replace function app.limpar_cargos_extras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cargo_id is distinct from old.cargo_id then
    update public.membros_cargos mc set excluido_em = now()
    where mc.membro_id = new.id and mc.excluido_em is null
      and (mc.cargo_id = new.cargo_id
           or (select c.tipo from public.cargos c where c.id = mc.cargo_id)
              <> (select c.tipo from public.cargos c where c.id = new.cargo_id));
  end if;
  return null;
end;
$$;
revoke execute on function app.limpar_cargos_extras() from public, anon, authenticated;
create trigger membros_limpar_extras after update of cargo_id on public.membros
  for each row execute function app.limpar_cargos_extras();

alter table public.membros_cargos enable row level security;
revoke all on public.membros_cargos from anon, authenticated;
grant select on public.membros_cargos to authenticated;
grant insert (agencia_id, membro_id, cargo_id) on public.membros_cargos to authenticated;
grant update (excluido_em) on public.membros_cargos to authenticated;

create policy membros_cargos_ver on public.membros_cargos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or membro_id in (select m.membro_id from app.membro_atual() m))
  );
create policy membros_cargos_criar on public.membros_cargos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));
create policy membros_cargos_editar on public.membros_cargos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('membros.gerenciar')));

-- ---------------------------------------------------------------------------
-- Onde o cargo único era comparado: agora vale qualquer um dos cargos da pessoa
-- ---------------------------------------------------------------------------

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
  where m.ativo and m.excluido_em is null and app.membro_tem_cargo(m.id, p_cargo);
  if cardinality(v_pessoas) = 1 then
    return v_pessoas[1];
  end if;
  return null;
end;
$$;

create or replace function app.candidatos_da_etapa(p_cliente uuid, p_cargo uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.pessoa_id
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
  where p_cargo is not null and m.ativo and m.excluido_em is null and app.membro_tem_cargo(m.id, p_cargo);
$$;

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
    join public.cargos c on c.id in (select app.cargos_do_membro(m.id))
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
     )
     and not exists (
       select 1
       from public.membros m
       join public.cargos c on c.id in (select app.cargos_do_membro(m.id))
       where m.agencia_id = new.agencia_id and m.pessoa_id = new.criado_por
         and m.ativo and m.excluido_em is null and 'clientes.ver_todos' = any (c.permissoes)
     ) then
    insert into public.cliente_equipe (agencia_id, cliente_id, pessoa_id, criado_por)
    values (new.agencia_id, new.id, new.criado_por, new.criado_por)
    on conflict (cliente_id, pessoa_id) where excluido_em is null do nothing;
  end if;
  return new;
end;
$$;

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
  select mb.id as membro_id, c.tipo,
         exists (
           select 1 from public.cargos cx
           where cx.id in (select app.cargos_do_membro(mb.id)) and 'tarefas.concluir_qualquer' = any (cx.permissoes)
         ) as gestao
    into m
  from public.membros mb
  join public.cargos c on c.id = mb.cargo_id
  where mb.agencia_id = new.agencia_id and mb.pessoa_id = new.pessoa_id and mb.ativo and mb.excluido_em is null;
  if not found or m.tipo <> 'equipe' then
    raise exception 'O responsável precisa ser da equipe da agência.' using errcode = '23514';
  end if;
  if new.tipo = 'aprovacao_cliente' then
    raise exception 'A aprovação do cliente não tem responsável da equipe.' using errcode = '23514';
  end if;
  if not app.membro_tem_cargo(m.membro_id, new.cargo_id) and not m.gestao then
    raise exception 'Essa pessoa não tem o cargo desta tarefa.' using errcode = '23514';
  end if;
  if not app.pessoa_atende_cliente(new.pessoa_id, new.cliente_id, new.agencia_id) then
    raise exception 'Essa pessoa não está na equipe deste cliente.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function app.pode_agir_na_tarefa(p_tarefa public.tarefas)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if app.posso('tarefas.concluir_qualquer') then
    return true;
  end if;
  if p_tarefa.tipo = 'aprovacao_cliente' then
    return false;
  end if;
  if p_tarefa.pessoa_id is not null then
    return p_tarefa.pessoa_id = auth.uid();
  end if;
  return p_tarefa.cargo_id is not null and p_tarefa.cargo_id in (select app.meus_cargos());
end;
$$;

create or replace function public.salvar_briefing(p_peca uuid, p_campos jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
  v_gestao  boolean;
  v_pode_b  boolean;
  v_pode_c  boolean;
  k         text;
  v_max     integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para editar o briefing.' using errcode = '42501';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Dados do briefing inválidos.' using errcode = '22023';
  end if;

  select * into v_peca from public.pecas
  where id = p_peca and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça já está encerrada.' using errcode = 'P0001';
  end if;

  v_gestao := app.posso('tarefas.concluir_qualquer');
  v_pode_b := v_gestao or app.posso('pedidos.triar') or exists (
    select 1 from public.tarefas t
    where t.peca_id = p_peca and t.entrega = 'briefing' and t.cargo_id in (select app.meus_cargos()));
  v_pode_c := v_gestao or exists (
    select 1 from public.tarefas t
    where t.peca_id = p_peca and t.entrega = 'conteudo' and t.cargo_id in (select app.meus_cargos()));

  for k in select jsonb_object_keys(p_campos) loop
    if k not in ('objetivo', 'publico', 'mensagem_principal', 'chamada_acao', 'referencias', 'observacoes', 'conteudo') then
      raise exception 'Campo desconhecido: %.', k using errcode = '22023';
    end if;
    if k = 'conteudo' and not v_pode_c then
      raise exception 'O conteúdo é escrito por quem tem a etapa de conteúdo (ou a gestão).' using errcode = '42501';
    end if;
    if k <> 'conteudo' and not v_pode_b then
      raise exception 'O briefing é preenchido pelo atendimento (ou pela gestão).' using errcode = '42501';
    end if;
    v_max := case when k = 'conteudo' then 20000 else 3000 end;
    if length(coalesce(p_campos ->> k, '')) > v_max then
      raise exception 'Texto longo demais em "%".', k using errcode = '22023';
    end if;
  end loop;

  insert into public.peca_briefings (agencia_id, cliente_id, peca_id)
  values (v_agencia, v_peca.cliente_id, p_peca)
  on conflict (peca_id) do nothing;

  update public.peca_briefings set
    objetivo           = case when p_campos ? 'objetivo' then nullif(btrim(p_campos ->> 'objetivo'), '') else objetivo end,
    publico            = case when p_campos ? 'publico' then nullif(btrim(p_campos ->> 'publico'), '') else publico end,
    mensagem_principal = case when p_campos ? 'mensagem_principal' then nullif(btrim(p_campos ->> 'mensagem_principal'), '') else mensagem_principal end,
    chamada_acao       = case when p_campos ? 'chamada_acao' then nullif(btrim(p_campos ->> 'chamada_acao'), '') else chamada_acao end,
    referencias        = case when p_campos ? 'referencias' then nullif(btrim(p_campos ->> 'referencias'), '') else referencias end,
    observacoes        = case when p_campos ? 'observacoes' then nullif(btrim(p_campos ->> 'observacoes'), '') else observacoes end,
    conteudo           = case when p_campos ? 'conteudo' then nullif(btrim(p_campos ->> 'conteudo'), '') else conteudo end
  where peca_id = p_peca;
end;
$$;
