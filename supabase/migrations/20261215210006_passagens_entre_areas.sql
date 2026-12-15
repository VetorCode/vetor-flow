-- Passagem automática entre áreas (POP 4 a 6). Quando uma etapa fecha, nasce a tarefa da próxima área,
-- com prazo, e quem recebe é avisado:
--   contrato criado pela proposta aprovada   -> Administração: revisar o contrato (2 dias úteis)
--   contrato ativado (primeira vez do cliente) -> Atendimento: kickoff e ficha (5 dias úteis)
--   kickoff feito                             -> Atendimento: validar a ficha (3 dias úteis)
--   ficha validada                            -> Operação: receber a conta e o calendário (1 dia útil)
-- Renovação (cliente que já teve contrato) não repete o kickoff. A passagem é da área: quem tem a
-- permissão da área vê, assume e conclui.

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao', 'contrato', 'passagem'));

create table public.passagens (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  tipo           text not null check (tipo in ('revisar_contrato', 'kickoff', 'validar_ficha', 'receber_operacao')),
  area           text not null check (area in ('administracao', 'atendimento', 'operacao')),
  cliente_id     uuid not null,
  contrato_id    uuid,
  titulo         text not null check (char_length(titulo) <= 200),
  descricao      text check (descricao is null or char_length(descricao) <= 1000),
  prazo          date,
  responsavel_id uuid,
  situacao       text not null default 'aberta' check (situacao in ('aberta', 'feita')),
  feita_em       timestamptz,
  feita_por      uuid,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id),
  foreign key (agencia_id, responsavel_id) references public.membros (agencia_id, id)
);
create unique index passagens_unica on public.passagens (contrato_id, tipo) where excluido_em is null;
create index passagens_agencia_situacao on public.passagens (agencia_id, situacao) where excluido_em is null;
create trigger passagens_atualizado_em before update on public.passagens
  for each row execute function app.tocar_atualizado_em();

-- A permissão que dá acesso a cada área.
create or replace function app.posso_na_area(p_area text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.sou_equipe() and case p_area
    when 'administracao' then app.posso('contratos.editar')
    when 'atendimento' then app.posso('clientes.editar')
    when 'operacao' then app.posso('pedidos.triar')
    else false end;
$$;
revoke execute on function app.posso_na_area(text) from public, anon;
grant execute on function app.posso_na_area(text) to authenticated;

alter table public.passagens enable row level security;
revoke all on public.passagens from anon, authenticated;
grant select on public.passagens to authenticated;
create policy passagens_ver on public.passagens for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (
      (select app.posso_na_area(area))
      or responsavel_id in (select m.id from public.membros m where m.pessoa_id = (select auth.uid()))
    )
  );

-- Quem é da área (pessoas ativas da equipe cujo cargo tem a permissão da área).
create or replace function app.pessoas_da_area(p_agencia uuid, p_area text)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.pessoa_id from public.membros m
  where m.agencia_id = p_agencia and m.ativo and m.excluido_em is null
    and (exists (select 1 from public.cargos ca where ca.id = m.cargo_id and ca.tipo = 'equipe'
                   and ca.permissoes && case p_area when 'administracao' then array['contratos.editar']
                        when 'atendimento' then array['clientes.editar'] else array['pedidos.triar'] end)
         or exists (select 1 from public.membros_cargos mc join public.cargos ca on ca.id = mc.cargo_id
                     where mc.membro_id = m.id and mc.excluido_em is null and ca.tipo = 'equipe'
                       and ca.permissoes && case p_area when 'administracao' then array['contratos.editar']
                            when 'atendimento' then array['clientes.editar'] else array['pedidos.triar'] end));
$$;
revoke execute on function app.pessoas_da_area(uuid, text) from public, anon, authenticated;

-- Cria a passagem (uma por contrato e tipo) e avisa a área.
create or replace function app.criar_passagem(
  p_agencia uuid, p_tipo text, p_area text, p_cliente uuid, p_contrato uuid, p_titulo text,
  p_descricao text, p_dias_uteis integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente text;
  v_prazo   date := app.somar_dias_uteis(app.hoje(), p_dias_uteis);
begin
  insert into public.passagens (agencia_id, tipo, area, cliente_id, contrato_id, titulo, descricao, prazo)
  values (p_agencia, p_tipo, p_area, p_cliente, p_contrato, p_titulo, p_descricao, v_prazo)
  on conflict do nothing;
  if not found then
    return;
  end if;
  select nome into v_cliente from public.clientes where id = p_cliente;
  insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id)
  select p_agencia, x, 'passagem', left(p_titulo || ' (' || v_cliente || ')', 200),
         left(coalesce(p_descricao || ' ', '') || 'Prazo: ' || to_char(v_prazo, 'DD/MM/YYYY') || '.', 500),
         p_cliente
  from app.pessoas_da_area(p_agencia, p_area) x
  where x is distinct from auth.uid();
end;
$$;
revoke execute on function app.criar_passagem(uuid, text, text, uuid, uuid, text, text, integer) from public, anon, authenticated;

create or replace function app.passagem_contrato_novo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.proposta_id is not null and new.status = 'rascunho' then
    perform app.criar_passagem(new.agencia_id, 'revisar_contrato', 'administracao', new.cliente_id, new.id,
      'Revisar o contrato e enviar para assinatura',
      'A proposta foi aprovada e o contrato está em rascunho. Confira itens, valores e vigência, e envie para assinatura.',
      2);
  end if;
  return new;
end;
$$;
revoke execute on function app.passagem_contrato_novo() from public, anon, authenticated;
create trigger contratos_passagem_novo after insert on public.contratos
  for each row execute function app.passagem_contrato_novo();

create or replace function app.passagem_contrato_ativo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'ativo' and old.status is distinct from 'ativo' then
    -- a revisão do contrato se cumpriu com a ativação
    update public.passagens set situacao = 'feita', feita_em = now(), feita_por = auth.uid()
     where contrato_id = new.id and tipo = 'revisar_contrato' and situacao = 'aberta' and excluido_em is null;
    -- renovação (o cliente já teve contrato) não repete o kickoff
    if not exists (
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
revoke execute on function app.passagem_contrato_ativo() from public, anon, authenticated;
create trigger contratos_passagem_ativo after update of status on public.contratos
  for each row execute function app.passagem_contrato_ativo();

create or replace function app.pode_na_passagem(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.passagens p
    where p.id = p_id and p.agencia_id = app.agencia_ativa() and p.excluido_em is null and app.sou_equipe()
      and (app.posso_na_area(p.area)
           or p.responsavel_id in (select m.id from public.membros m where m.pessoa_id = auth.uid()))
  );
$$;
revoke execute on function app.pode_na_passagem(uuid) from public, anon;
grant execute on function app.pode_na_passagem(uuid) to authenticated;

create or replace function public.assumir_passagem(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membro uuid;
begin
  if auth.uid() is null or not app.pode_na_passagem(p_id) then
    raise exception 'Passagem não encontrada ou sem permissão.' using errcode = 'P0001';
  end if;
  select id into v_membro from public.membros
   where agencia_id = app.agencia_ativa() and pessoa_id = auth.uid() and ativo and excluido_em is null;
  update public.passagens set responsavel_id = v_membro
   where id = p_id and situacao = 'aberta';
  if not found then
    raise exception 'Esta passagem já foi concluída.' using errcode = 'P0001';
  end if;
end;
$$;

-- Conclui e, quando a etapa tem seguinte, abre a passagem da próxima área.
create or replace function public.concluir_passagem(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.passagens;
begin
  if auth.uid() is null or not app.pode_na_passagem(p_id) then
    raise exception 'Passagem não encontrada ou sem permissão.' using errcode = 'P0001';
  end if;
  update public.passagens set situacao = 'feita', feita_em = now(), feita_por = auth.uid()
   where id = p_id and situacao = 'aberta'
   returning * into v_p;
  if not found then
    raise exception 'Esta passagem já foi concluída.' using errcode = 'P0001';
  end if;
  if v_p.tipo = 'kickoff' then
    perform app.criar_passagem(v_p.agencia_id, 'validar_ficha', 'atendimento', v_p.cliente_id, v_p.contrato_id,
      'Validar a ficha do cliente',
      'Kickoff feito. Envie a ata, monte a ficha e peça a validação do cliente.', 3);
  elsif v_p.tipo = 'validar_ficha' then
    perform app.criar_passagem(v_p.agencia_id, 'receber_operacao', 'operacao', v_p.cliente_id, v_p.contrato_id,
      'Receber a conta: ficha e calendário das primeiras entregas',
      'A ficha está validada. Leia a ficha, confira o calendário e comece a produzir.', 1);
  end if;
end;
$$;

revoke execute on function public.assumir_passagem(uuid), public.concluir_passagem(uuid) from public, anon;
grant execute on function public.assumir_passagem(uuid), public.concluir_passagem(uuid) to authenticated;

-- Contrato a vencer: o aviso diz o passo do POP 8 que vale para o marco.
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
    where c.status = 'ativo' and c.excluido_em is null and cl.excluido_em is null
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
