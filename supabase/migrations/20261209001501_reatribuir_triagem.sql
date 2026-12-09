-- Reatribuição manual da triagem: quem tem a permissão de triar passa o pedido para outra pessoa que
-- também possa triar e atenda o cliente. A pessoa nova recebe o aviso "triagem". Sem responsável
-- (p_pessoa nulo), o pedido volta ao responsável padrão do atendimento do cliente.

-- Quem pode receber a triagem deste pedido: equipe ativa da agência, com a permissão de triar em
-- algum dos cargos, que atende o cliente do pedido.
create or replace function public.candidatos_triagem(p_pedido uuid)
returns table (pessoa_id uuid, nome text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_cliente uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para triar pedidos.' using errcode = '42501';
  end if;
  select p.cliente_id into v_cliente from public.pedidos p
  where p.id = p_pedido and p.agencia_id = v_agencia and p.excluido_em is null
    and p.cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  return query
  select pe.id, pe.nome
  from public.membros m
  join public.pessoas pe on pe.id = m.pessoa_id
  where m.agencia_id = v_agencia and m.ativo and m.excluido_em is null
    and exists (
      select 1 from public.cargos c
      where c.id in (select app.cargos_do_membro(m.id))
        and c.tipo = 'equipe' and 'pedidos.triar' = any (c.permissoes)
    )
    and app.pessoa_atende_cliente(m.pessoa_id, v_cliente, v_agencia)
  order by pe.nome;
end;
$$;
revoke execute on function public.candidatos_triagem(uuid) from public, anon;
grant execute on function public.candidatos_triagem(uuid) to authenticated;

create or replace function public.reatribuir_triagem(p_pedido uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_ped     public.pedidos;
  v_novo    uuid := p_pessoa;
  v_cargo   uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para triar pedidos.' using errcode = '42501';
  end if;
  select * into v_ped from public.pedidos p
  where p.id = p_pedido and p.agencia_id = v_agencia and p.excluido_em is null
    and p.cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_ped.estado <> 'triagem' then
    raise exception 'Este pedido já foi triado.' using errcode = 'P0001';
  end if;

  if v_novo is null then
    select c.id into v_cargo from public.cargos c
    where c.agencia_id = v_agencia and c.chave = 'atendimento' and c.excluido_em is null limit 1;
    v_novo := app.responsavel_padrao(v_ped.cliente_id, v_cargo);
  elsif not exists (select 1 from public.candidatos_triagem(p_pedido) c where c.pessoa_id = v_novo) then
    raise exception 'Essa pessoa não pode triar este pedido.' using errcode = '42501';
  end if;

  if v_novo is not distinct from v_ped.triagem_responsavel_id then
    return;
  end if;
  update public.pedidos set triagem_responsavel_id = v_novo where id = p_pedido;
  perform app.notificar(v_agencia, v_novo, 'triagem',
                        'Pedido passado para você triar: #' || v_ped.numero || ' ' || v_ped.titulo,
                        case when v_ped.prazo_triagem is not null then 'Prazo: ' || to_char(v_ped.prazo_triagem, 'DD/MM/YYYY') end,
                        p_pedido, null, null);
end;
$$;
revoke execute on function public.reatribuir_triagem(uuid, uuid) from public, anon;
grant execute on function public.reatribuir_triagem(uuid, uuid) to authenticated;
