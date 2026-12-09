-- Reorganiza os tipos de serviço na ordem comercial da agência:
-- 1 Marketing estratégico, 2 Branding, 3 Design, 4 Marketing digital, 5 Inbound marketing,
-- 6 Audiovisual, 7 Site. Tráfego pago passa a fazer parte do Inbound e Motion do Audiovisual.
do $$
declare
  v_ag uuid;
  v_est uuid; v_bra uuid; v_des uuid; v_dig uuid; v_inb uuid; v_aud uuid; v_sit uuid;
  v_traf uuid; v_mot uuid;
begin
  for v_ag in select id from public.agencias loop
    select id into v_est from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'marketing estratégico';
    select id into v_bra from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) in ('design e branding', 'branding') order by criado_em limit 1;
    select id into v_des from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'design';
    select id into v_dig from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) in ('social media', 'marketing digital') order by criado_em limit 1;
    select id into v_inb from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'inbound marketing';
    select id into v_aud from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'audiovisual';
    select id into v_sit from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'site';
    select id into v_traf from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'tráfego pago';
    select id into v_mot from public.servicos where agencia_id = v_ag and excluido_em is null and lower(nome) = 'motion';

    update public.servicos set nome = 'Branding', ordem = 2, icone = 'badge-check', cor = '#7c3aed' where id = v_bra;
    update public.servicos set nome = 'Marketing digital', ordem = 4, icone = 'smartphone', cor = '#ec4899' where id = v_dig;
    update public.servicos set ordem = 1 where id = v_est;
    update public.servicos set ordem = 3, icone = 'palette', cor = '#a855f7' where id = v_des;
    update public.servicos set ordem = 5, icone = 'magnet', cor = '#16a34a' where id = v_inb;
    update public.servicos set ordem = 6 where id = v_aud;
    update public.servicos set ordem = 7 where id = v_sit;

    -- Tráfego pago vira parte do Inbound (formato e itens de contrato vão junto)
    if v_traf is not null and v_inb is not null then
      update public.formatos set servico_id = v_inb where agencia_id = v_ag and servico_id = v_traf;
      update public.contrato_itens set servico_id = v_inb where agencia_id = v_ag and servico_id = v_traf;
      update public.servicos set ativo = false, ordem = 90 where id = v_traf;
    end if;
    -- Motion vira parte do Audiovisual
    if v_mot is not null and v_aud is not null then
      update public.formatos set servico_id = v_aud where agencia_id = v_ag and servico_id = v_mot;
      update public.contrato_itens set servico_id = v_aud where agencia_id = v_ag and servico_id = v_mot;
      update public.servicos set ativo = false, ordem = 91 where id = v_mot;
    end if;

    -- Marketing estratégico: pesquisas, estratégias e campanhas
    if v_est is not null then
      update public.formatos set nome = 'Estratégia', ordem = 2
        where agencia_id = v_ag and servico_id = v_est and lower(nome) = 'entrega de marketing estratégico'
          and not exists (select 1 from public.formatos x where x.agencia_id = v_ag and x.excluido_em is null and lower(x.nome) = 'estratégia');
      insert into public.formatos (agencia_id, servico_id, nome, ordem)
      select v_ag, v_est, n.nome, n.ordem
      from (values ('Pesquisa', 1), ('Campanha', 3)) as n (nome, ordem)
      where not exists (select 1 from public.formatos x where x.agencia_id = v_ag and x.excluido_em is null and lower(x.nome) = lower(n.nome));
    end if;
  end loop;
end $$;

-- Serviços que algum cliente da equipe tem em contrato ativo (alimenta o menu lateral).
-- Não exige a permissão de ver contratos: devolve só os ids dos serviços, nada de valores.
create function public.servicos_contratados()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct coalesce(i.servico_id, f.servico_id)
  from public.contrato_itens i
  join public.contratos c on c.id = i.contrato_id and c.agencia_id = i.agencia_id
  left join public.formatos f on f.id = i.formato_id and f.agencia_id = i.agencia_id
  where i.agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and i.excluido_em is null
    and c.excluido_em is null
    and c.status = 'ativo'
    and c.cliente_id in (select app.clientes_da_equipe())
    and coalesce(i.servico_id, f.servico_id) is not null;
$$;
revoke execute on function public.servicos_contratados() from public, anon;
grant execute on function public.servicos_contratados() to authenticated;
