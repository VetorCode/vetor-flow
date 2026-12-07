-- Vetor Flow · Fase 0 · Registro de atividade imutável
--
-- Quem, quando, antes e depois. Gravado por trigger (ninguém insere à mão) e
-- protegido contra alteração e exclusão, inclusive pelo dono do banco.

create table public.atividades (
  id          uuid primary key default gen_random_uuid(),
  -- sem cascade: a agência não pode ser apagada levando junto o seu histórico.
  agencia_id  uuid not null references public.agencias (id),
  ator_id     uuid,
  acao        text not null check (acao in ('criar', 'alterar', 'excluir', 'restaurar', 'remover')),
  tabela      text not null,
  registro_id uuid,
  antes       jsonb,
  depois      jsonb,
  origem      text not null default 'app',
  criado_em   timestamptz not null default now()
);
create index atividades_agencia_data on public.atividades (agencia_id, criado_em desc);
create index atividades_registro on public.atividades (tabela, registro_id);

create or replace function app.registrar_atividade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_acao   text;
  v_agencia uuid;
begin
  if tg_op = 'UPDATE' then
    -- ignora atualizações que só mexem no carimbo de data
    if (v_antes - 'atualizado_em') = (v_depois - 'atualizado_em') then
      return new;
    end if;
    v_acao := case
      when old.excluido_em is null and new.excluido_em is not null then 'excluir'
      when old.excluido_em is not null and new.excluido_em is null then 'restaurar'
      else 'alterar'
    end;
  elsif tg_op = 'INSERT' then
    v_acao := 'criar';
  else
    v_acao := 'remover';
  end if;

  if tg_table_name = 'agencias' then
    v_agencia := coalesce(v_depois, v_antes) ->> 'id';
  else
    v_agencia := coalesce(v_depois, v_antes) ->> 'agencia_id';
  end if;

  insert into public.atividades (agencia_id, ator_id, acao, tabela, registro_id, antes, depois, origem)
  values (
    v_agencia,
    auth.uid(),
    v_acao,
    tg_table_name,
    (coalesce(v_depois, v_antes) ->> 'id')::uuid,
    v_antes,
    v_depois,
    case when auth.uid() is null then 'sistema'
         else coalesce(nullif(current_setting('app.origem', true), ''), 'app') end
  );

  return coalesce(new, old);
end;
$$;

create or replace function app.atividades_imutaveis()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'O registro de atividade é imutável' using errcode = '42501';
end;
$$;

create trigger atividades_sem_alteracao before update or delete on public.atividades
  for each row execute function app.atividades_imutaveis();
create trigger atividades_sem_truncate before truncate on public.atividades
  for each statement execute function app.atividades_imutaveis();

revoke execute on function app.registrar_atividade(), app.atividades_imutaveis()
  from public, anon, authenticated;

-- Tabelas com rastro nesta fase (permissões, vínculos e cadastro de cliente).
create trigger agencias_atividade after insert or update or delete on public.agencias
  for each row execute function app.registrar_atividade();
create trigger cargos_atividade after insert or update or delete on public.cargos
  for each row execute function app.registrar_atividade();
create trigger membros_atividade after insert or update or delete on public.membros
  for each row execute function app.registrar_atividade();
create trigger clientes_atividade after insert or update or delete on public.clientes
  for each row execute function app.registrar_atividade();
create trigger acessos_cliente_atividade after insert or update or delete on public.acessos_cliente
  for each row execute function app.registrar_atividade();
create trigger convites_atividade after insert or update or delete on public.convites
  for each row execute function app.registrar_atividade();

alter table public.atividades enable row level security;
revoke all on public.atividades from anon, authenticated;
grant select on public.atividades to authenticated;

create policy atividades_ver on public.atividades for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.posso('membros.gerenciar')) or (select app.posso('relatorios.ver')))
  );
