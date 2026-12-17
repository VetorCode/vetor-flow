-- Peça de um formato que ainda não tinha tarefas cadastradas nasce sem tarefas e o pedido não anda.
-- Esta função deixa o atendimento gerar as tarefas depois que o formato for configurado.

create or replace function public.gerar_tarefas_da_peca(p_peca uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
  n      integer;
begin
  if auth.uid() is null or not app.posso('pedidos.triar') then
    raise exception 'Só o atendimento gera as tarefas da peça.' using errcode = '42501';
  end if;
  select * into v_peca from public.pecas
   where id = p_peca and agencia_id = app.agencia_ativa() and excluido_em is null for update;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0001';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça já foi encerrada.' using errcode = '22023';
  end if;
  if exists (select 1 from public.tarefas where peca_id = p_peca and excluido_em is null) then
    raise exception 'Esta peça já tem tarefas.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.formato_tarefas
     where formato_id = v_peca.formato_id and agencia_id = v_peca.agencia_id and excluido_em is null
  ) then
    raise exception 'O formato desta peça ainda não tem tarefas. Cadastre em Configurações › Formatos.'
      using errcode = '22023';
  end if;

  perform app.criar_tarefas_da_peca(p_peca);
  select count(*) into n from public.tarefas where peca_id = p_peca and excluido_em is null;
  perform app.recalcular_peca(p_peca);
  return n;
end;
$$;
revoke all on function public.gerar_tarefas_da_peca(uuid) from public, anon;
grant execute on function public.gerar_tarefas_da_peca(uuid) to authenticated;
