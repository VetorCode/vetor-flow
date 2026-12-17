-- Tarefas criadas antes de alguém ser vinculado à equipe do cliente (ou antes da pessoa ter o cargo)
-- ficavam sem responsável para sempre. Agora, ao vincular a pessoa à equipe do cliente ou dar um cargo
-- a ela, as tarefas abertas sem responsável que passam a ter dono único são atribuídas.

create or replace function app.atribuir_tarefas_sem_responsavel(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  v_pessoa uuid;
begin
  for t in
    select id, cliente_id, cargo_id from public.tarefas
     where cliente_id = p_cliente and excluido_em is null and pessoa_id is null
       and status in ('pendente', 'em_andamento') and tipo <> 'aprovacao_cliente' and cargo_id is not null
  loop
    v_pessoa := app.responsavel_padrao(t.cliente_id, t.cargo_id);
    if v_pessoa is not null then
      update public.tarefas set pessoa_id = v_pessoa where id = t.id;
    end if;
  end loop;
end;
$$;
revoke execute on function app.atribuir_tarefas_sem_responsavel(uuid) from public, anon, authenticated;

create or replace function app.gatilho_equipe_atribui_tarefas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.excluido_em is null then
    perform app.atribuir_tarefas_sem_responsavel(new.cliente_id);
  end if;
  return null;
end;
$$;
revoke execute on function app.gatilho_equipe_atribui_tarefas() from public, anon, authenticated;
create trigger cliente_equipe_atribui_tarefas after insert or update of excluido_em on public.cliente_equipe
  for each row execute function app.gatilho_equipe_atribui_tarefas();

create or replace function app.gatilho_cargo_atribui_tarefas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c uuid;
begin
  if new.excluido_em is not null then
    return null;
  end if;
  for c in
    select ce.cliente_id from public.cliente_equipe ce
      join public.membros m on m.pessoa_id = ce.pessoa_id and m.agencia_id = ce.agencia_id
     where m.id = new.membro_id and ce.excluido_em is null
    union
    select cl.id from public.clientes cl where cl.responsavel_id = new.membro_id
  loop
    perform app.atribuir_tarefas_sem_responsavel(c);
  end loop;
  return null;
end;
$$;
revoke execute on function app.gatilho_cargo_atribui_tarefas() from public, anon, authenticated;
create trigger membros_cargos_atribui_tarefas after insert or update of excluido_em on public.membros_cargos
  for each row execute function app.gatilho_cargo_atribui_tarefas();

-- Conserta o que já existe.
select app.atribuir_tarefas_sem_responsavel(id) from public.clientes;
