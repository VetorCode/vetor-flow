-- Mantém as funções originais disponíveis durante a troca da release.
alter table public.pulse_encaminhamentos add column urgente boolean not null default false;

create function public.pulse_encaminhar(p_run uuid,p_mensagem uuid,p_resumo text,p_evidencia text,
  p_confianca numeric,p_prazo timestamptz,p_urgente boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare novo boolean;
begin
  novo := public.pulse_encaminhar(p_run,p_mensagem,p_resumo,p_evidencia,p_confianca,p_prazo);
  if novo and p_urgente then
    update public.pulse_encaminhamentos set urgente=true
      where agencia_id=public.pulse_agencia_origem() and mensagem_id=p_mensagem and evidencia=p_evidencia;
  end if;
  return novo;
end $$;

create function public.pulse_reservar_aviso_formatado()
returns table(aviso uuid,pedido uuid,numero bigint,cliente text,solicitante text,
  resumo text,prazo date,urgente boolean)
language plpgsql security definer set search_path='' as $$
declare item record;
begin
  select * into item from public.pulse_reservar_aviso();
  if not found then return; end if;
  return query
    select item.aviso,item.pedido,item.numero,c.nome::text,autor.nome::text,
      e.resumo,(e.prazo at time zone 'America/Sao_Paulo')::date,e.urgente
    from public.pulse_encaminhamentos e
    join public.pedidos p on p.id=e.pedido_id and p.agencia_id=e.agencia_id
    join public.clientes c on c.id=p.cliente_id and c.agencia_id=e.agencia_id
    join public.pulse_mensagens m on m.id=e.mensagem_id and m.agencia_id=e.agencia_id
    join public.pulse_participantes autor on autor.id=m.participante_id and autor.agencia_id=e.agencia_id
    where e.id=item.aviso and e.agencia_id=public.pulse_agencia_origem();
  if not found then raise exception 'Dados do aviso indisponíveis'; end if;
end $$;

revoke all on function public.pulse_encaminhar(uuid,uuid,text,text,numeric,timestamptz,boolean),
  public.pulse_reservar_aviso_formatado() from public,anon,authenticated,service_role;
grant execute on function public.pulse_encaminhar(uuid,uuid,text,text,numeric,timestamptz,boolean),
  public.pulse_reservar_aviso_formatado() to vetor_pulse_worker;
