-- Exclusão de tarefa por quem gerencia a agência (dono e gestão: permissão configuracoes.editar).
-- A tarefa sai da fila (status cancelada + exclusão lógica); se era a da vez, a próxima começa.

create or replace function public.excluir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag      uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_prox    public.tarefas;
  v_status  text;
  v_abertas integer;
begin
  if auth.uid() is null or v_ag is null or not app.posso('configuracoes.editar') then
    raise exception 'Só o dono ou a gestão pode excluir tarefas.' using errcode = '42501';
  end if;

  select * into v_t from public.tarefas
  where id = p_tarefa and agencia_id = v_ag and excluido_em is null
  for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;

  select status into v_status from public.pecas where id = v_t.peca_id;
  if v_status in ('cancelada', 'concluida') then
    raise exception 'A peça já foi encerrada.' using errcode = 'P0001';
  end if;
  if v_t.status not in ('pendente', 'em_andamento') then
    raise exception 'Só dá para excluir tarefa que ainda não foi concluída.' using errcode = 'P0001';
  end if;
  if v_t.tipo = 'aprovacao_cliente' and exists (
    select 1 from public.versoes where peca_id = v_t.peca_id and estado = 'enviada' and excluido_em is null
  ) then
    raise exception 'Há uma versão aguardando o cliente: decida nela antes de excluir esta etapa.' using errcode = 'P0001';
  end if;

  select count(*) into v_abertas from public.tarefas
  where peca_id = v_t.peca_id and id <> v_t.id and status in ('pendente', 'em_andamento') and excluido_em is null;
  if v_abertas = 0 then
    raise exception 'É a última tarefa em aberto da peça. Cancele a peça em vez de excluir a tarefa.' using errcode = 'P0001';
  end if;

  if v_t.status = 'em_andamento' then
    select * into v_prox from public.tarefas
    where peca_id = v_t.peca_id and id <> v_t.id and status = 'pendente' and excluido_em is null
    order by ordem limit 1;
    if not found then
      raise exception 'Não há próxima etapa para assumir a vez.' using errcode = 'P0001';
    end if;
    if v_prox.tipo = 'aprovacao_cliente' then
      raise exception 'Esta etapa vem logo antes da aprovação do cliente: conclua-a em vez de excluir.' using errcode = 'P0001';
    end if;
  end if;

  update public.tarefas set status = 'cancelada', excluido_em = now() where id = v_t.id;

  if v_t.status = 'em_andamento' then
    update public.tarefas n
    set status = 'em_andamento', iniciada_em = now(),
        pessoa_id = coalesce(n.pessoa_id, app.responsavel_padrao(n.cliente_id, n.cargo_id))
    where n.id = v_prox.id;
  end if;
  perform app.recalcular_peca(v_t.peca_id);
end;
$$;

revoke execute on function public.excluir_tarefa(uuid) from public, anon;
grant execute on function public.excluir_tarefa(uuid) to authenticated;

-- Prazo da tarefa: quem gerencia ou tria pode mudar (menu de ações rápidas da tarefa).
create or replace function public.definir_prazo_tarefa(p_tarefa uuid, p_prazo date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag uuid := app.agencia_ativa();
  v_t  public.tarefas;
begin
  if auth.uid() is null or v_ag is null or not (app.posso('configuracoes.editar') or app.posso('pedidos.triar')) then
    raise exception 'Só o dono, a gestão ou quem faz a triagem pode mudar o prazo.' using errcode = '42501';
  end if;
  select * into v_t from public.tarefas
  where id = p_tarefa and agencia_id = v_ag and excluido_em is null and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  if v_t.status not in ('pendente', 'em_andamento') then
    raise exception 'Só dá para mudar o prazo de tarefa em aberto.' using errcode = 'P0001';
  end if;
  if p_prazo is not null and (p_prazo < date '2020-01-01' or p_prazo > date '2100-12-31') then
    raise exception 'Prazo fora do permitido.' using errcode = '22023';
  end if;
  update public.tarefas set prazo = p_prazo where id = v_t.id;
end;
$$;

revoke execute on function public.definir_prazo_tarefa(uuid, date) from public, anon;
grant execute on function public.definir_prazo_tarefa(uuid, date) to authenticated;
