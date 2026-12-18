-- A proposta pode ser ligada a um lead depois de criada, trocada de lead ou desligada (p_lead nulo).
-- Só vale para proposta ainda em aberto e lead da mesma agência que não esteja encerrado.
create or replace function public.ligar_proposta_ao_lead(p_proposta uuid, p_lead uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
begin
  if p_lead is not null and not exists (
    select 1 from public.leads
     where id = p_lead and agencia_id = v_agencia and excluido_em is null
       and etapa not in ('ganho', 'perdido')
  ) then
    raise exception 'Lead não encontrado ou já encerrado.' using errcode = 'P0001';
  end if;
  update public.propostas set lead_id = p_lead
   where id = p_proposta and agencia_id = v_agencia and excluido_em is null
     and status not in ('aprovada', 'recusada');
  if not found then
    raise exception 'Proposta não encontrada ou já decidida.' using errcode = 'P0001';
  end if;
  if p_lead is not null then
    update public.leads set etapa = 'proposta', etapa_em = now()
     where id = p_lead and agencia_id = v_agencia and etapa in ('prospeccao', 'qualificacao', 'reuniao');
  end if;
end;
$$;
revoke execute on function public.ligar_proposta_ao_lead(uuid, uuid) from public, anon;
grant execute on function public.ligar_proposta_ao_lead(uuid, uuid) to authenticated;
