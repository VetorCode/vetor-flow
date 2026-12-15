-- Contrato de projeto (pagamento único) não tem kickoff nem renovação.
-- Ativado, vai direto para a Operação com o briefing que o comercial trouxe na proposta; se faltar
-- informação, o atendimento marca uma reunião de briefing por conta própria.
create or replace function app.passagem_contrato_ativo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'ativo' and old.status is distinct from 'ativo' then
    update public.passagens set situacao = 'feita', feita_em = now(), feita_por = auth.uid()
     where contrato_id = new.id and tipo = 'revisar_contrato' and situacao = 'aberta' and excluido_em is null;
    if new.tipo = 'projeto' then
      perform app.criar_passagem(new.agencia_id, 'receber_operacao', 'operacao', new.cliente_id, new.id,
        'Receber o projeto e começar a produzir',
        'Projeto ativo. Leia o briefing da proposta. Se faltar informação para executar, peça ao atendimento uma reunião de briefing com o cliente antes de começar.', 1);
    elsif not exists (
      select 1 from public.contratos o
      where o.agencia_id = new.agencia_id and o.cliente_id = new.cliente_id and o.id <> new.id
        and o.status in ('ativo', 'encerrado') and o.excluido_em is null
    ) then
      perform app.criar_passagem(new.agencia_id, 'kickoff', 'atendimento', new.cliente_id, new.id,
        'Fazer o kickoff e montar a ficha do cliente',
        'Contrato ativo. Agende o kickoff, reúna acessos e materiais, e monte a ficha antes de produzir.', 5);
    end if;
  end if;
  return new;
end;
$$;

-- Contrato a vencer: projeto (pagamento único) não tem renovação.
create or replace function app.gerar_avisos_contratos(p_hoje date default app.hoje())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r       record;
  v_dias  integer;
  v_marco integer;
  v_passo text;
  v_n     integer := 0;
begin
  for r in
    select c.id, c.agencia_id, c.cliente_id, c.titulo, c.vigencia_fim, cl.nome as cliente
    from public.contratos c
    join public.clientes cl on cl.agencia_id = c.agencia_id and cl.id = c.cliente_id
    where c.status = 'ativo' and c.tipo = 'recorrente' and c.excluido_em is null and cl.excluido_em is null
      and c.vigencia_fim is not null and c.vigencia_fim - p_hoje <= 90 and c.vigencia_fim - p_hoje >= -7
  loop
    v_dias := r.vigencia_fim - p_hoje;
    v_marco := case when v_dias <= 0 then 0 when v_dias <= 30 then 30 when v_dias <= 60 then 60
                    when v_dias <= 75 then 75 else 90 end;
    v_passo := case v_marco
      when 90 then 'Levante o histórico: metas, relatórios, atrasos, pagamentos e nota de satisfação.'
      when 75 then 'Faça a reunião de renovação com quem decide, levando os resultados.'
      when 60 then 'Monte a nova proposta no Flow, com reajuste e ajustes de escopo.'
      when 30 then 'Registre a decisão: renova, amplia, pausa ou conclui. Contrato novo assinado ou aviso de encerramento.'
      else 'Combine a renovação ou o encerramento com o cliente.' end;
    insert into public.contrato_avisos (contrato_id, vigencia_fim, marco, agencia_id)
    values (r.id, r.vigencia_fim, v_marco, r.agencia_id)
    on conflict do nothing;
    continue when not found;

    insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id)
    select r.agencia_id, x.pessoa_id, 'contrato',
           left(case when v_dias < 0 then 'Contrato vencido: ' when v_dias = 0 then 'Contrato vence hoje: '
                     else 'Contrato a vencer: ' end || r.titulo || ' (' || r.cliente || ')', 200),
           left(case when v_dias < 0 then 'A vigência terminou em ' || to_char(r.vigencia_fim, 'DD/MM/YYYY') || '.'
                     when v_dias = 0 then 'A vigência termina hoje.'
                     else 'A vigência termina em ' || to_char(r.vigencia_fim, 'DD/MM/YYYY') || ' (faltam ' || v_dias || ' dias).' end
                || ' ' || v_passo, 500),
           r.cliente_id
    from (
      select m.pessoa_id from public.clientes cl
      join public.membros m on m.agencia_id = cl.agencia_id and m.id = cl.responsavel_id
      where cl.agencia_id = r.agencia_id and cl.id = r.cliente_id
      union
      select m.pessoa_id from public.membros m
      where m.agencia_id = r.agencia_id
        and (exists (select 1 from public.cargos ca where ca.id = m.cargo_id and ca.tipo = 'equipe'
                       and ca.permissoes && array['contratos.editar', 'propostas.editar'])
             or exists (select 1 from public.membros_cargos mc
                          join public.cargos ca on ca.id = mc.cargo_id
                         where mc.membro_id = m.id and mc.excluido_em is null and ca.tipo = 'equipe'
                           and ca.permissoes && array['contratos.editar', 'propostas.editar']))
    ) x
    join public.membros mm on mm.agencia_id = r.agencia_id and mm.pessoa_id = x.pessoa_id
      and mm.ativo and mm.excluido_em is null
    join public.cargos c2 on c2.id = mm.cargo_id and c2.tipo = 'equipe';
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
