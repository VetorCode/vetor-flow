-- Gera cliente e contrato em rascunho para uma proposta que já está aprovada mas ainda não tem
-- contrato (as trazidas da Base44 entraram só como histórico). Mesma regra de decidir_proposta.
create or replace function public.gerar_contrato_da_proposta(p_id uuid, p_vigencia_inicio date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia  uuid := app.agencia_ativa();
  v_p        public.propostas;
  v_cliente  uuid;
  v_contrato uuid;
  v_mensal   numeric(12, 2);
  v_inicio   date := coalesce(p_vigencia_inicio, app.hoje());
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe()
     or not app.posso('propostas.editar') or not app.posso('contratos.editar') then
    raise exception 'Sem permissão para criar o contrato desta proposta.' using errcode = '42501';
  end if;
  select * into v_p from public.propostas
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = 'P0001';
  end if;
  if v_p.status <> 'aprovada' then
    raise exception 'Só proposta aprovada gera contrato por aqui.' using errcode = 'P0001';
  end if;
  if v_p.contrato_id is not null then
    raise exception 'Esta proposta já tem contrato.' using errcode = 'P0001';
  end if;

  v_cliente := v_p.cliente_id;
  if v_cliente is null and v_p.lead_id is not null then
    select cliente_id into v_cliente from public.leads
     where id = v_p.lead_id and agencia_id = v_agencia;
  end if;
  if v_cliente is null then
    insert into public.clientes (agencia_id, nome, status)
    values (v_agencia, coalesce(v_p.prospecto_nome, 'Cliente'), 'ativo')
    returning id into v_cliente;
    if v_p.contato_nome is not null then
      insert into public.contatos (agencia_id, cliente_id, nome, email, telefone)
      values (v_agencia, v_cliente, v_p.contato_nome, v_p.contato_email, v_p.contato_telefone);
    end if;
  else
    update public.clientes set status = 'ativo'
     where agencia_id = v_agencia and id = v_cliente and status = 'prospect';
  end if;

  select coalesce(sum(quantidade * valor_unitario) filter (where periodicidade = 'mensal'), 0)
    into v_mensal
  from public.proposta_itens
  where proposta_id = p_id and agencia_id = v_agencia and excluido_em is null and incluido;

  insert into public.contratos (agencia_id, cliente_id, proposta_id, titulo, status, vigencia_inicio,
    modelo_cobranca, valor_mensal, tipo)
  values (v_agencia, v_cliente, p_id, left('Proposta ' || v_p.numero || ' · ' || v_p.titulo, 120),
    'rascunho', v_inicio, case when v_mensal > 0 then 'mensal' else 'avulso' end,
    nullif(v_mensal, 0), case when v_mensal > 0 then 'recorrente' else 'projeto' end)
  returning id into v_contrato;

  insert into public.contrato_itens (agencia_id, contrato_id, formato_id, servico_id, quantidade,
    periodicidade, valor_unitario)
  select v_agencia, v_contrato, i.formato_id, i.servico_id, i.quantidade, i.periodicidade, i.valor_unitario
  from public.proposta_itens i
  where i.proposta_id = p_id and i.agencia_id = v_agencia and i.excluido_em is null and i.incluido
    and (i.formato_id is not null or i.servico_id is not null)
  order by i.ordem;

  update public.propostas
     set cliente_id = v_cliente, contrato_id = v_contrato, prospecto_nome = null
   where id = p_id;
  if v_p.lead_id is not null then
    update public.leads set cliente_id = v_cliente
     where id = v_p.lead_id and agencia_id = v_agencia and cliente_id is null;
  end if;
  return jsonb_build_object('cliente_id', v_cliente, 'contrato_id', v_contrato);
end;
$$;
revoke execute on function public.gerar_contrato_da_proposta(uuid, date) from public, anon;
grant execute on function public.gerar_contrato_da_proposta(uuid, date) to authenticated;
