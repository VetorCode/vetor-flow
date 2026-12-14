-- Excluir proposta: quem tem "propostas.editar" exclui as que não foram aprovadas (como antes);
-- a proposta já aprovada só pode ser excluída pelo dono da agência. A exclusão continua lógica.
-- O cliente e o contrato que a aprovação criou não são apagados: seguem no sistema.
create or replace function public.excluir_proposta(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_status  text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para excluir propostas.' using errcode = '42501';
  end if;
  select status into v_status from public.propostas
   where id = p_id and agencia_id = v_agencia and excluido_em is null;
  if v_status is null then
    raise exception 'Proposta não encontrada.' using errcode = 'P0001';
  end if;
  if v_status = 'aprovada' and not app.sou_dono() then
    raise exception 'Só o dono da agência exclui uma proposta aprovada.' using errcode = '42501';
  end if;
  update public.propostas set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null;
  update public.proposta_itens set excluido_em = now()
   where proposta_id = p_id and agencia_id = v_agencia and excluido_em is null;
end;
$$;
revoke execute on function public.excluir_proposta(uuid) from public, anon;
grant execute on function public.excluir_proposta(uuid) to authenticated;
