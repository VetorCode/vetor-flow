-- Excluir pedido (exclusão lógica): só dono e gestão, e só de pedido já cancelado.
create or replace function public.excluir_pedido(p_pedido uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag uuid := app.agencia_ativa();
  v_p  public.pedidos;
begin
  if auth.uid() is null or v_ag is null or not app.posso('configuracoes.editar') then
    raise exception 'Só o dono ou a gestão pode excluir pedidos.' using errcode = '42501';
  end if;
  select * into v_p from public.pedidos
  where id = p_pedido and agencia_id = v_ag and excluido_em is null
  for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_p.estado <> 'cancelado' then
    raise exception 'Cancele o pedido antes de excluir.' using errcode = 'P0001';
  end if;
  update public.pedidos set excluido_em = now() where id = v_p.id;
end;
$$;

revoke execute on function public.excluir_pedido(uuid) from public, anon;
grant execute on function public.excluir_pedido(uuid) to authenticated;
