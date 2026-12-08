-- Vetor Flow · Fase 1 · Contratos com franquia
--
-- * contratos: vigência, cobrança, valor por km, SLA e reajuste de um cliente.
-- * contrato_itens: o que está contratado (formato ou serviço), quantidade,
--   periodicidade, alerta em % e regra de excedente.
-- * consumos: livro-razão da franquia (reserva, consumo, estorno, excedente
--   autorizado). Só entra; nunca é alterado nem apagado.
-- * saldo_contrato: view que soma os consumos. O saldo NÃO é gravado em lugar
--   nenhum, então não tem como dessincronizar.
-- Reserva, consumo e estorno por peça entram junto com Pedidos; aqui já fica a
-- tabela e a autorização de excedente.

-- ---------------------------------------------------------------------------
-- Contratos
-- ---------------------------------------------------------------------------

create table public.contratos (
  id                   uuid primary key default gen_random_uuid(),
  agencia_id           uuid not null references public.agencias (id) on delete cascade,
  cliente_id           uuid not null,
  proposta_id          uuid, -- a FK entra com o módulo de propostas
  titulo               text not null check (length(btrim(titulo)) between 2 and 120),
  status               text not null default 'rascunho'
                       check (status in ('rascunho', 'ativo', 'encerrado', 'cancelado')),
  vigencia_inicio      date not null,
  vigencia_fim         date,
  modelo_cobranca      text not null default 'mensal'
                       check (modelo_cobranca in ('mensal', 'por_entrega', 'avulso')),
  valor_mensal         numeric(12, 2) check (valor_mensal >= 0),
  valor_por_km         numeric(8, 2) check (valor_por_km >= 0),
  sla                  text,
  reajuste             text,
  franquia_acumulativa boolean not null default false,
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now(),
  criado_por           uuid default auth.uid(),
  excluido_em          timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  constraint contrato_vigencia check (vigencia_fim is null or vigencia_fim >= vigencia_inicio)
);
create index contratos_cliente on public.contratos (cliente_id);

create table public.contrato_itens (
  id                uuid primary key default gen_random_uuid(),
  agencia_id        uuid not null references public.agencias (id) on delete cascade,
  contrato_id       uuid not null,
  formato_id        uuid,
  servico_id        uuid,
  quantidade        integer not null check (quantidade > 0),
  periodicidade     text not null default 'mensal' check (periodicidade in ('mensal', 'vigencia', 'avulso')),
  alerta_percentual integer not null default 80 check (alerta_percentual between 1 and 100),
  regra_excedente   text not null default 'pedir_autorizacao'
                    check (regra_excedente in ('pedir_autorizacao', 'gerar_proposta', 'bloquear')),
  valor_unitario    numeric(12, 2) check (valor_unitario >= 0),
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now(),
  criado_por        uuid default auth.uid(),
  excluido_em       timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id),
  foreign key (agencia_id, formato_id) references public.formatos (agencia_id, id),
  foreign key (agencia_id, servico_id) references public.servicos (agencia_id, id),
  -- o item é de um formato OU de um serviço (nunca os dois, nunca nenhum)
  constraint item_formato_ou_servico check ((formato_id is null) <> (servico_id is null))
);
create index contrato_itens_contrato on public.contrato_itens (contrato_id);

create table public.consumos (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  contrato_item_id uuid not null,
  peca_id          uuid, -- a FK entra com o módulo de peças
  competencia      text not null check (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  tipo             text not null check (tipo in ('reserva', 'consumo', 'estorno', 'excedente_autorizado')),
  -- o que o estorno desfaz: uma reserva ou um consumo
  estorna          text check (estorna in ('reserva', 'consumo')),
  quantidade       integer not null default 1 check (quantidade > 0),
  valor            numeric(12, 2) check (valor >= 0),
  autorizado_por   uuid,
  observacao       text,
  criado_em        timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  foreign key (agencia_id, contrato_item_id) references public.contrato_itens (agencia_id, id),
  constraint consumo_estorno check ((tipo = 'estorno') = (estorna is not null)),
  constraint consumo_autorizacao check ((tipo = 'excedente_autorizado') = (autorizado_por is not null))
);
create index consumos_item on public.consumos (contrato_item_id, competencia);

create trigger contratos_atualizado_em before update on public.contratos
  for each row execute function app.tocar_atualizado_em();
create trigger contrato_itens_atualizado_em before update on public.contrato_itens
  for each row execute function app.tocar_atualizado_em();

-- Consumos são livro-razão: não mudam e não somem (nem para o dono do banco, por engano).
create or replace function app.consumos_imutaveis()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Consumos não podem ser alterados nem apagados. Registre um estorno.';
end;
$$;
revoke execute on function app.consumos_imutaveis() from public, anon, authenticated;

create trigger consumos_imutaveis before update or delete on public.consumos
  for each row execute function app.consumos_imutaveis();

-- ---------------------------------------------------------------------------
-- Rastro
-- ---------------------------------------------------------------------------

create trigger contratos_atividade after insert or update or delete on public.contratos
  for each row execute function app.registrar_atividade();
create trigger contrato_itens_atividade after insert or update or delete on public.contrato_itens
  for each row execute function app.registrar_atividade();
create trigger consumos_atividade after insert on public.consumos
  for each row execute function app.registrar_atividade();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

-- Clientes em que a pessoa logada pode ver o contrato (acesso ao portal com "ver contrato").
create or replace function app.meus_clientes_contrato()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ac.cliente_id
  from public.acessos_cliente ac
  where ac.pessoa_id = auth.uid()
    and ac.agencia_id = app.agencia_ativa()
    and ac.excluido_em is null
    and ac.pode_ver_contrato
    and app.sou_membro();
$$;
revoke execute on function app.meus_clientes_contrato() from public, anon;
grant execute on function app.meus_clientes_contrato() to authenticated;

alter table public.contratos      enable row level security;
alter table public.contrato_itens enable row level security;
alter table public.consumos       enable row level security;

revoke all on public.contratos, public.contrato_itens, public.consumos from anon, authenticated;

grant select on public.contratos, public.contrato_itens, public.consumos to authenticated;
grant insert (agencia_id, cliente_id, titulo, status, vigencia_inicio, vigencia_fim, modelo_cobranca,
              valor_mensal, valor_por_km, sla, reajuste, franquia_acumulativa)
  on public.contratos to authenticated;
grant update (titulo, status, vigencia_inicio, vigencia_fim, modelo_cobranca, valor_mensal,
              valor_por_km, sla, reajuste, franquia_acumulativa, excluido_em)
  on public.contratos to authenticated;
grant insert (agencia_id, contrato_id, formato_id, servico_id, quantidade, periodicidade,
              alerta_percentual, regra_excedente, valor_unitario)
  on public.contrato_itens to authenticated;
grant update (quantidade, periodicidade, alerta_percentual, regra_excedente, valor_unitario, excluido_em)
  on public.contrato_itens to authenticated;
-- consumos: nenhum insert/update direto. Entram por funções (autorizar_excedente e,
-- depois, as de pedido/peça).

-- Equipe com contratos.ver, ou contato do cliente com "ver contrato".
create policy contratos_ver on public.contratos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver')))
      or cliente_id in (select app.meus_clientes_contrato())
    )
  );
create policy contratos_criar on public.contratos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));
create policy contratos_editar on public.contratos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));

create policy contrato_itens_ver on public.contrato_itens for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver')))
      or contrato_id in (
        select c.id from public.contratos c where c.cliente_id in (select app.meus_clientes_contrato())
      )
    )
  );
create policy contrato_itens_criar on public.contrato_itens for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));
create policy contrato_itens_editar on public.contrato_itens for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar')));

create policy consumos_ver on public.consumos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver')))
      or contrato_item_id in (
        select i.id from public.contrato_itens i
        join public.contratos c on c.agencia_id = i.agencia_id and c.id = i.contrato_id
        where c.cliente_id in (select app.meus_clientes_contrato())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Saldo: soma dos consumos por item e competência
-- ---------------------------------------------------------------------------
-- Itens mensais têm uma linha por competência (as com movimento mais o mês atual).
-- Itens de vigência ou avulsos têm uma linha só, com competência 'vigencia'.
-- Com franquia acumulativa, o contratado e o usado vão somando mês a mês.
--   reservado = reservas - consumos - estornos de reserva
--   consumido = consumos - estornos de consumo
--   excedente = o que passou do contratado; autorizado = excedente já autorizado

create view public.saldo_contrato with (security_invoker = true) as
with itens as (
  select i.id as contrato_item_id, i.agencia_id, i.contrato_id, i.quantidade, i.periodicidade,
         i.alerta_percentual, i.regra_excedente, c.franquia_acumulativa, c.vigencia_inicio
  from public.contrato_itens i
  join public.contratos c on c.agencia_id = i.agencia_id and c.id = i.contrato_id
  where i.excluido_em is null and c.excluido_em is null
),
periodos as (
  select it.*, 'vigencia'::text as competencia
  from itens it where it.periodicidade <> 'mensal'
  union
  select it.*, k.competencia
  from itens it
  join (
    select contrato_item_id, competencia from public.consumos
    union
    select i2.id, to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM')
    from public.contrato_itens i2
  ) k on k.contrato_item_id = it.contrato_item_id
  where it.periodicidade = 'mensal'
),
somas as (
  select p.*,
    s.reservas, s.consumos, s.estorno_reserva, s.estorno_consumo, s.autorizado
  from periodos p
  cross join lateral (
    select
      coalesce(sum(k.quantidade) filter (where k.tipo = 'reserva'), 0)::int                  as reservas,
      coalesce(sum(k.quantidade) filter (where k.tipo = 'consumo'), 0)::int                  as consumos,
      coalesce(sum(k.quantidade) filter (where k.tipo = 'estorno' and k.estorna = 'reserva'), 0)::int as estorno_reserva,
      coalesce(sum(k.quantidade) filter (where k.tipo = 'estorno' and k.estorna = 'consumo'), 0)::int as estorno_consumo,
      coalesce(sum(k.quantidade) filter (where k.tipo = 'excedente_autorizado'), 0)::int     as autorizado
    from public.consumos k
    where k.contrato_item_id = p.contrato_item_id
      and case
            when p.periodicidade <> 'mensal' then true
            when p.franquia_acumulativa then k.competencia <= p.competencia
            else k.competencia = p.competencia
          end
  ) s
),
calc as (
  select z.*,
    case
      when z.periodicidade = 'mensal' and z.franquia_acumulativa then
        z.quantidade * greatest(
          1,
          (extract(year from to_date(z.competencia || '-01', 'YYYY-MM-DD'))::int - extract(year from z.vigencia_inicio)::int) * 12
          + extract(month from to_date(z.competencia || '-01', 'YYYY-MM-DD'))::int - extract(month from z.vigencia_inicio)::int + 1
        )
      else z.quantidade
    end as contratado,
    greatest(z.reservas - z.consumos - z.estorno_reserva, 0) as reservado,
    greatest(z.consumos - z.estorno_consumo, 0) as consumido
  from somas z
)
select
  contrato_item_id, agencia_id, contrato_id, competencia,
  contratado, reservado, consumido,
  greatest(contratado - reservado - consumido, 0)  as saldo,
  greatest(reservado + consumido - contratado, 0)  as excedente,
  autorizado                                       as excedente_autorizado,
  round((reservado + consumido) * 100.0 / contratado, 1) as percentual,
  alerta_percentual,
  regra_excedente,
  ((reservado + consumido) * 100.0 / contratado) >= alerta_percentual as em_alerta
from calc;

revoke all on public.saldo_contrato from anon, authenticated;
grant select on public.saldo_contrato to authenticated;

-- ---------------------------------------------------------------------------
-- Autorizar excedente: quem, quando e valor ficam gravados no consumo
-- ---------------------------------------------------------------------------

create or replace function public.autorizar_excedente(
  p_item        uuid,
  p_competencia text,
  p_quantidade  integer,
  p_valor       numeric default null,
  p_observacao  text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_regra   text;
  v_id      uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('excedente.autorizar') then
    raise exception 'Sem permissão para autorizar excedente.' using errcode = '42501';
  end if;

  select i.regra_excedente into v_regra
  from public.contrato_itens i
  where i.id = p_item and i.agencia_id = v_agencia and i.excluido_em is null;
  if not found then
    raise exception 'Item de contrato não encontrado.' using errcode = 'P0002';
  end if;
  if v_regra = 'bloquear' then
    raise exception 'Este item bloqueia excedente: ajuste o contrato antes de autorizar.' using errcode = 'P0001';
  end if;

  insert into public.consumos (agencia_id, contrato_item_id, competencia, tipo, quantidade, valor, autorizado_por, observacao)
  values (v_agencia, p_item, p_competencia, 'excedente_autorizado', p_quantidade, p_valor, auth.uid(), nullif(btrim(p_observacao), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.autorizar_excedente(uuid, text, integer, numeric, text) from public, anon;
grant execute on function public.autorizar_excedente(uuid, text, integer, numeric, text) to authenticated;
