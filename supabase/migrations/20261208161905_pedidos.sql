-- Vetor Flow · Fase 1 · Pedidos, peças e tarefas
--
-- Cadeia: Cliente → Contrato → Pedido → Peça → Tarefa.
--
-- * pedidos: entram em "triagem". A triagem (triar_pedido) escolhe o contrato e
--   define as peças; cada peça reserva 1 unidade na franquia do contrato.
-- * pecas: nascem com as tarefas do seu formato, com prazos calculados em dias
--   úteis (para trás a partir da data de publicação, ou para frente a partir de hoje).
-- * tarefas: andam em sequência. Concluir uma inicia a próxima. O status da peça e
--   o estado do pedido são CALCULADOS pelas tarefas; ninguém move status à mão.
-- * Franquia: peça criada = reserva; peça concluída = consumo; peça cancelada = estorno
--   (livro-razão `consumos`). Sem saldo (nem excedente autorizado), a triagem é recusada.

-- ---------------------------------------------------------------------------
-- Dias úteis (sábado e domingo; feriados entram com o calendário da agência)
-- ---------------------------------------------------------------------------

create or replace function app.somar_dias_uteis(p_data date, p_dias integer)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  d date := p_data;
  n integer := abs(p_dias);
  passo integer := case when p_dias < 0 then -1 else 1 end;
begin
  while n > 0 loop
    d := d + passo;
    if extract(isodow from d) < 6 then
      n := n - 1;
    end if;
  end loop;
  return d;
end;
$$;

create or replace function app.hoje()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Sao_Paulo')::date; $$;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias (id) on delete cascade,
  numero          integer not null,
  cliente_id      uuid not null,
  contrato_id     uuid,
  titulo          text not null check (length(btrim(titulo)) between 2 and 120),
  briefing        text,
  objetivo        text,
  origem          text not null default 'painel' check (origem in ('painel', 'portal', 'ciclo_mensal')),
  prioridade      text not null default 'normal' check (prioridade in ('baixa', 'normal', 'alta', 'urgente')),
  complexidade    text check (complexidade in ('P', 'M', 'G', 'GG')),
  mes_referencia  text check (mes_referencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  estado          text not null default 'triagem' check (estado in ('triagem', 'em_producao', 'concluido', 'cancelado')),
  prazo_prometido date,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid(),
  excluido_em     timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, numero),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id)
);
create index pedidos_cliente on public.pedidos (cliente_id);
create index pedidos_estado on public.pedidos (agencia_id, estado);

-- Número sequencial por agência (#1, #2…), sem buracos nem corrida.
create or replace function app.numerar_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.agencia_id::text, 7));
  select coalesce(max(numero), 0) + 1 into new.numero from public.pedidos where agencia_id = new.agencia_id;
  return new;
end;
$$;
revoke execute on function app.numerar_pedido() from public, anon, authenticated;
create trigger pedidos_numero before insert on public.pedidos
  for each row execute function app.numerar_pedido();

create table public.pecas (
  id                     uuid primary key default gen_random_uuid(),
  agencia_id             uuid not null references public.agencias (id) on delete cascade,
  pedido_id              uuid not null,
  formato_id             uuid not null,
  contrato_item_id       uuid not null,
  titulo                 text not null check (length(btrim(titulo)) between 1 and 160),
  plataforma             text,
  data_publicacao        date,
  -- mês (AAAA-MM) em que a peça pesa na franquia; reserva, consumo e estorno usam o mesmo
  competencia            text not null check (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status                 text not null default 'em_producao'
                         check (status in ('em_producao', 'revisao_interna', 'aprovacao_cliente', 'em_ajuste',
                                           'aprovada', 'publicada', 'concluida', 'cancelada')),
  rodadas_ajuste_usadas  integer not null default 0 check (rodadas_ajuste_usadas >= 0),
  excedente              boolean not null default false,
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now(),
  criado_por             uuid default auth.uid(),
  excluido_em            timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, pedido_id) references public.pedidos (agencia_id, id),
  foreign key (agencia_id, formato_id) references public.formatos (agencia_id, id),
  foreign key (agencia_id, contrato_item_id) references public.contrato_itens (agencia_id, id)
);
create index pecas_pedido on public.pecas (pedido_id);
create index pecas_status on public.pecas (agencia_id, status);

create table public.tarefas (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  peca_id        uuid not null,
  ordem          integer not null,
  titulo         text not null,
  tipo           text not null check (tipo in ('trabalho', 'aprovacao_interna', 'aprovacao_cliente')),
  cargo_id       uuid,
  pessoa_id      uuid references public.pessoas (id),
  pos_publicacao boolean not null default false,
  prazo          date,
  status         text not null default 'pendente' check (status in ('pendente', 'em_andamento', 'concluida', 'cancelada')),
  iniciada_em    timestamptz,
  concluida_em   timestamptz,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  unique (peca_id, ordem),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, cargo_id) references public.cargos (agencia_id, id)
);
create index tarefas_peca on public.tarefas (peca_id, ordem);
create index tarefas_pessoa on public.tarefas (pessoa_id) where status in ('pendente', 'em_andamento');

create trigger pedidos_atualizado_em before update on public.pedidos
  for each row execute function app.tocar_atualizado_em();
create trigger pecas_atualizado_em before update on public.pecas
  for each row execute function app.tocar_atualizado_em();
create trigger tarefas_atualizado_em before update on public.tarefas
  for each row execute function app.tocar_atualizado_em();

-- Responsável da tarefa: membro ativo da equipe, do cargo da tarefa (ou da gestão).
create or replace function app.valida_responsavel_tarefa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
begin
  if new.pessoa_id is null then
    return new;
  end if;
  select c.id as cargo_id, c.tipo, c.nome, c.permissoes into m
  from public.membros mb
  join public.cargos c on c.id = mb.cargo_id
  where mb.agencia_id = new.agencia_id and mb.pessoa_id = new.pessoa_id and mb.ativo and mb.excluido_em is null;
  if not found or m.tipo <> 'equipe' then
    raise exception 'O responsável precisa ser da equipe da agência.' using errcode = '23514';
  end if;
  if new.tipo = 'aprovacao_cliente' then
    raise exception 'A aprovação do cliente não tem responsável da equipe.' using errcode = '23514';
  end if;
  if m.cargo_id is distinct from new.cargo_id and not ('tarefas.concluir_qualquer' = any (m.permissoes)) then
    raise exception 'Essa pessoa não tem o cargo desta tarefa.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_responsavel_tarefa() from public, anon, authenticated;
create trigger tarefas_responsavel before insert or update of pessoa_id on public.tarefas
  for each row execute function app.valida_responsavel_tarefa();

-- Ligação da franquia com a peça: uma reserva, um consumo e um estorno por peça, no máximo.
alter table public.consumos
  add foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id);
create unique index consumos_uma_reserva_por_peca on public.consumos (peca_id) where tipo = 'reserva';
create unique index consumos_um_consumo_por_peca on public.consumos (peca_id) where tipo = 'consumo';
create unique index consumos_um_estorno_por_peca on public.consumos (peca_id) where tipo = 'estorno';

-- ---------------------------------------------------------------------------
-- Rastro
-- ---------------------------------------------------------------------------

create trigger pedidos_atividade after insert or update on public.pedidos
  for each row execute function app.registrar_atividade();
create trigger pecas_atividade after insert or update on public.pecas
  for each row execute function app.registrar_atividade();
create trigger tarefas_atividade after update on public.tarefas
  for each row execute function app.registrar_atividade();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.pedidos enable row level security;
alter table public.pecas   enable row level security;
alter table public.tarefas enable row level security;

revoke all on public.pedidos, public.pecas, public.tarefas from anon, authenticated;

grant select on public.pedidos, public.pecas, public.tarefas to authenticated;
grant insert (agencia_id, cliente_id, titulo, briefing, objetivo, prioridade, complexidade, mes_referencia, prazo_prometido)
  on public.pedidos to authenticated;
grant update (titulo, briefing, objetivo, prioridade, complexidade, mes_referencia, prazo_prometido)
  on public.pedidos to authenticated;
grant update (titulo, plataforma) on public.pecas to authenticated;
-- estado, contrato, status, prazos e responsáveis só mudam pelas funções abaixo.

-- Equipe vê tudo da agência; contato do cliente vê os pedidos do próprio cliente.
create policy pedidos_ver on public.pedidos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or cliente_id in (select app.meus_clientes()))
  );
create policy pedidos_criar on public.pedidos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.criar')));
create policy pedidos_editar on public.pedidos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

-- O cliente só vê peças de aprovação do cliente em diante, e nunca as tarefas.
create policy pecas_ver on public.pecas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      (select app.sou_equipe())
      or (
        status in ('aprovacao_cliente', 'em_ajuste', 'aprovada', 'publicada', 'concluida')
        and pedido_id in (select p.id from public.pedidos p where p.cliente_id in (select app.meus_clientes()))
      )
    )
  );
create policy pecas_editar on public.pecas for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('pedidos.triar')));

create policy tarefas_ver on public.tarefas for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));

-- ---------------------------------------------------------------------------
-- Tarefas de uma peça nova (vêm do formato) e prazos
-- ---------------------------------------------------------------------------
-- Com data de publicação: a última tarefa antes da publicação vence nessa data e as
-- anteriores são calculadas para trás (cada tarefa "ocupa" os seus dias úteis).
-- Tarefas pós-publicação (resultado, relatório) contam a partir dela. Sem data, os
-- prazos contam para frente a partir de hoje. A primeira tarefa já nasce em andamento.

create or replace function app.criar_tarefas_da_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca    public.pecas;
  v_titulos text[];
  v_tipos   text[];
  v_cargos  uuid[];
  v_pos     boolean[];
  v_dias    integer[];
  v_prazos  date[];
  v_ordens  integer[];
  n         integer;
  i         integer;
  v_d       date;
begin
  select * into v_peca from public.pecas where id = p_peca;

  select array_agg(s.titulo order by s.o), array_agg(s.tipo order by s.o), array_agg(s.cargo_id order by s.o),
         array_agg(s.pos_publicacao order by s.o), array_agg(s.dias order by s.o)
    into v_titulos, v_tipos, v_cargos, v_pos, v_dias
  from (
    select row_number() over (order by ft.pos_publicacao, ft.ordem, ft.id) as o,
           ft.titulo, ft.tipo, ft.cargo_id, ft.pos_publicacao, ft.dias
    from public.formato_tarefas ft
    where ft.formato_id = v_peca.formato_id and ft.agencia_id = v_peca.agencia_id and ft.excluido_em is null
  ) s;

  n := coalesce(cardinality(v_titulos), 0);
  if n = 0 then
    return;
  end if;
  v_prazos := array_fill(null::date, array[n]);

  if v_peca.data_publicacao is not null then
    v_d := v_peca.data_publicacao;
    for i in reverse n..1 loop
      if not v_pos[i] then
        v_prazos[i] := v_d;
        v_d := app.somar_dias_uteis(v_d, -v_dias[i]);
      end if;
    end loop;
    v_d := v_peca.data_publicacao;
  else
    v_d := app.hoje();
    for i in 1..n loop
      if not v_pos[i] then
        v_d := app.somar_dias_uteis(v_d, v_dias[i]);
        v_prazos[i] := v_d;
      end if;
    end loop;
  end if;
  for i in 1..n loop
    if v_pos[i] then
      v_d := app.somar_dias_uteis(v_d, v_dias[i]);
      v_prazos[i] := v_d;
    end if;
  end loop;

  for i in 1..n loop
    insert into public.tarefas (agencia_id, peca_id, ordem, titulo, tipo, cargo_id, pos_publicacao, prazo, status, iniciada_em)
    values (v_peca.agencia_id, v_peca.id, i, v_titulos[i], v_tipos[i], v_cargos[i], v_pos[i], v_prazos[i],
            case when i = 1 then 'em_andamento' else 'pendente' end,
            case when i = 1 then now() end);
  end loop;
end;
$$;
revoke execute on function app.criar_tarefas_da_peca(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Status da peça e estado do pedido: calculados a partir das tarefas
-- ---------------------------------------------------------------------------

create or replace function app.recalcular_pedido(p_pedido uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_abertas integer;
  v_feitas  integer;
begin
  select count(*) filter (where status not in ('concluida', 'cancelada')),
         count(*) filter (where status = 'concluida')
    into v_abertas, v_feitas
  from public.pecas where pedido_id = p_pedido and excluido_em is null;

  update public.pedidos set estado = case
      when v_abertas > 0 then 'em_producao'
      when v_feitas > 0 then 'concluido'
      else 'cancelado'
    end
  where id = p_pedido and estado <> 'triagem';
end;
$$;
revoke execute on function app.recalcular_pedido(uuid) from public, anon, authenticated;

-- Tarefa em andamento define a fase da peça. Terminou tudo: peça concluída, e a
-- reserva vira consumo na franquia.
create or replace function app.recalcular_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca    public.pecas;
  v_atual   public.tarefas;
  v_total   integer;
  v_abertas integer;
  v_aprovou boolean;
  v_status  text;
begin
  select * into v_peca from public.pecas where id = p_peca for update;
  if v_peca.status = 'cancelada' then
    return;
  end if;

  select count(*), count(*) filter (where status in ('pendente', 'em_andamento')),
         coalesce(bool_or(tipo = 'aprovacao_cliente' and status = 'concluida'), false)
    into v_total, v_abertas, v_aprovou
  from public.tarefas where peca_id = p_peca;

  if v_total > 0 and v_abertas = 0 then
    v_status := 'concluida';
  else
    select * into v_atual from public.tarefas where peca_id = p_peca and status = 'em_andamento' order by ordem limit 1;
    if not found then
      v_status := v_peca.status;
    elsif v_atual.pos_publicacao then
      v_status := 'publicada';
    elsif v_atual.tipo = 'aprovacao_cliente' then
      v_status := 'aprovacao_cliente';
    elsif v_atual.tipo = 'aprovacao_interna' then
      v_status := 'revisao_interna';
    elsif v_aprovou then
      v_status := 'aprovada';
    elsif v_peca.status = 'em_ajuste' then
      v_status := 'em_ajuste';
    else
      v_status := 'em_producao';
    end if;
  end if;

  update public.pecas set status = v_status where id = p_peca and status <> v_status;

  if v_status = 'concluida' then
    insert into public.consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo, quantidade)
    values (v_peca.agencia_id, v_peca.contrato_item_id, v_peca.id, v_peca.competencia, 'consumo', 1)
    on conflict do nothing;
  end if;

  perform app.recalcular_pedido(v_peca.pedido_id);
end;
$$;
revoke execute on function app.recalcular_peca(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triagem: escolhe o contrato, cria as peças, reserva a franquia e gera as tarefas
-- ---------------------------------------------------------------------------
-- p_pecas: [{"formato_id": "...", "quantidade": 3, "titulo": "...", "plataforma": "...",
--            "data_publicacao": "2026-12-20"}, ...]
-- Tudo ou nada: se faltar franquia (e não houver excedente autorizado), nada é criado.

create or replace function public.triar_pedido(p_pedido uuid, p_contrato uuid, p_pecas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_pedido  public.pedidos;
  v_contrato public.contratos;
  e         jsonb;
  v_formato public.formatos;
  v_item    public.contrato_itens;
  v_qtd     integer;
  v_data    date;
  v_comp    text;
  v_titulo  text;
  v_peca    uuid;
  v_saldo   record;
  v_total   integer := 0;
  v_msg     text;
  n         integer;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para triar pedidos.' using errcode = '42501';
  end if;

  select * into v_pedido from public.pedidos where id = p_pedido and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_pedido.estado <> 'triagem' then
    raise exception 'Este pedido já foi triado.' using errcode = 'P0001';
  end if;

  select * into v_contrato from public.contratos
  where id = p_contrato and agencia_id = v_agencia and cliente_id = v_pedido.cliente_id and excluido_em is null;
  if not found then
    raise exception 'Contrato inválido para este cliente.' using errcode = 'P0002';
  end if;
  if v_contrato.status <> 'ativo' then
    raise exception 'O contrato precisa estar Ativo para receber pedidos.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_pecas) <> 'array' or jsonb_array_length(p_pecas) not between 1 and 100 then
    raise exception 'Defina de 1 a 100 linhas de peças.' using errcode = '22023';
  end if;

  for e in select * from jsonb_array_elements(p_pecas) loop
    v_qtd := coalesce((e ->> 'quantidade')::integer, 1);
    if v_qtd not between 1 and 50 then
      raise exception 'Quantidade por linha: de 1 a 50.' using errcode = '22023';
    end if;
    v_data := nullif(e ->> 'data_publicacao', '')::date;

    select * into v_formato from public.formatos
    where id = (e ->> 'formato_id')::uuid and agencia_id = v_agencia and excluido_em is null and ativo;
    if not found then
      raise exception 'Formato não encontrado ou inativo.' using errcode = 'P0002';
    end if;

    -- item do contrato: o do próprio formato; se não houver, o do serviço inteiro
    select * into v_item from public.contrato_itens
    where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and formato_id = v_formato.id
    order by criado_em limit 1;
    if not found then
      select * into v_item from public.contrato_itens
      where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and servico_id = v_formato.servico_id
      order by criado_em limit 1;
    end if;
    if not found then
      raise exception 'O contrato não tem franquia para "%".', v_formato.nome using errcode = 'P0001';
    end if;

    perform 1 from public.contrato_itens where id = v_item.id for update; -- uma triagem por vez no item

    v_comp := coalesce(to_char(v_data, 'YYYY-MM'), v_pedido.mes_referencia, to_char(app.hoje(), 'YYYY-MM'));

    for n in 1..v_qtd loop
      v_titulo := coalesce(nullif(btrim(e ->> 'titulo'), ''), v_formato.nome);
      if v_qtd > 1 then
        v_titulo := v_titulo || ' ' || n || '/' || v_qtd;
      end if;

      insert into public.pecas (agencia_id, pedido_id, formato_id, contrato_item_id, titulo, plataforma, data_publicacao, competencia)
      values (v_agencia, v_pedido.id, v_formato.id, v_item.id, left(v_titulo, 160), nullif(btrim(e ->> 'plataforma'), ''), v_data, v_comp)
      returning id into v_peca;

      insert into public.consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo, quantidade)
      values (v_agencia, v_item.id, v_peca, v_comp, 'reserva', 1);

      select s.excedente, s.excedente_autorizado into v_saldo
      from public.saldo_contrato s
      where s.contrato_item_id = v_item.id
        and s.competencia = case when v_item.periodicidade = 'mensal' then v_comp else 'vigencia' end;

      if v_saldo.excedente > v_saldo.excedente_autorizado then
        v_msg := case v_item.regra_excedente
          when 'bloquear' then format('A franquia de "%s" acabou e o contrato bloqueia excedente.', v_formato.nome)
          when 'gerar_proposta' then format('A franquia de "%s" acabou. Gere uma proposta para o excedente.', v_formato.nome)
          else format('A franquia de "%s" acabou. Peça a autorização do excedente na aba Contratos do cliente e tente de novo.', v_formato.nome)
        end;
        raise exception '%', v_msg using errcode = 'P0001';
      end if;
      if v_saldo.excedente > 0 then
        update public.pecas set excedente = true where id = v_peca;
      end if;

      perform app.criar_tarefas_da_peca(v_peca);
      v_total := v_total + 1;
    end loop;
  end loop;

  update public.pedidos set contrato_id = v_contrato.id, estado = 'em_producao' where id = v_pedido.id;
  return v_total;
end;
$$;
revoke execute on function public.triar_pedido(uuid, uuid, jsonb) from public, anon;
grant execute on function public.triar_pedido(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Concluir tarefa: só o responsável (ou quem tem o cargo, se ninguém foi atribuído)
-- ou a gestão. A próxima começa sozinha.
-- ---------------------------------------------------------------------------

create or replace function public.concluir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_status  text;
  v_gestao  boolean;
  v_cargo   uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para concluir tarefas.' using errcode = '42501';
  end if;

  select * into v_t from public.tarefas where id = p_tarefa and agencia_id = v_agencia for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  select status into v_status from public.pecas where id = v_t.peca_id;
  if v_status = 'cancelada' then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;
  if v_t.status = 'concluida' then
    raise exception 'Esta tarefa já foi concluída.' using errcode = 'P0001';
  end if;
  if v_t.status <> 'em_andamento' then
    raise exception 'Esta tarefa ainda não começou: conclua as anteriores primeiro.' using errcode = 'P0001';
  end if;

  v_gestao := app.posso('tarefas.concluir_qualquer');
  if v_t.tipo = 'aprovacao_cliente' and not v_gestao then
    raise exception 'A aprovação do cliente é feita pelo cliente, no portal.' using errcode = '42501';
  end if;
  if not v_gestao then
    select m.cargo_id into v_cargo from app.membro_atual() m;
    if v_t.pessoa_id is not null then
      if v_t.pessoa_id <> auth.uid() then
        raise exception 'Esta tarefa está com outra pessoa.' using errcode = '42501';
      end if;
    elsif v_cargo is distinct from v_t.cargo_id then
      raise exception 'Só quem tem o cargo desta tarefa (ou a gestão) pode concluí-la.' using errcode = '42501';
    end if;
  end if;

  update public.tarefas set status = 'concluida', concluida_em = now() where id = v_t.id;
  update public.tarefas set status = 'em_andamento', iniciada_em = now()
  where id = (
    select id from public.tarefas where peca_id = v_t.peca_id and status = 'pendente' order by ordem limit 1
  );
  perform app.recalcular_peca(v_t.peca_id);
end;
$$;
revoke execute on function public.concluir_tarefa(uuid) from public, anon;
grant execute on function public.concluir_tarefa(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Atribuir responsável
-- ---------------------------------------------------------------------------

create or replace function public.atribuir_tarefa(p_tarefa uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_status  text;
begin
  if auth.uid() is null or v_agencia is null or not (app.posso('pedidos.triar') or app.posso('tarefas.concluir_qualquer')) then
    raise exception 'Sem permissão para atribuir tarefas.' using errcode = '42501';
  end if;
  select status into v_status from public.tarefas where id = p_tarefa and agencia_id = v_agencia;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  if v_status not in ('pendente', 'em_andamento') then
    raise exception 'Esta tarefa não está mais aberta.' using errcode = 'P0001';
  end if;
  update public.tarefas set pessoa_id = p_pessoa where id = p_tarefa; -- o gatilho valida a pessoa
end;
$$;
revoke execute on function public.atribuir_tarefa(uuid, uuid) from public, anon;
grant execute on function public.atribuir_tarefa(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar peça e pedido: estorno na franquia
-- ---------------------------------------------------------------------------

create or replace function app.cancelar_peca_interna(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
begin
  select * into v_peca from public.pecas where id = p_peca for update;
  insert into public.consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo, estorna, quantidade)
  values (v_peca.agencia_id, v_peca.contrato_item_id, v_peca.id, v_peca.competencia, 'estorno',
          case when v_peca.status = 'concluida' then 'consumo' else 'reserva' end, 1);
  update public.tarefas set status = 'cancelada' where peca_id = p_peca and status in ('pendente', 'em_andamento');
  update public.pecas set status = 'cancelada' where id = p_peca;
end;
$$;
revoke execute on function app.cancelar_peca_interna(uuid) from public, anon, authenticated;

create or replace function public.cancelar_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
begin
  if auth.uid() is null or v_agencia is null or not (app.posso('pedidos.triar') or app.posso('pecas.mover_status')) then
    raise exception 'Sem permissão para cancelar peças.' using errcode = '42501';
  end if;
  select * into v_peca from public.pecas where id = p_peca and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status = 'cancelada' then
    raise exception 'Esta peça já foi cancelada.' using errcode = 'P0001';
  end if;
  if v_peca.status = 'concluida' and not app.posso('pecas.mover_status') then
    raise exception 'Peça concluída só a gestão cancela (o consumo é estornado).' using errcode = '42501';
  end if;
  perform app.cancelar_peca_interna(p_peca);
  perform app.recalcular_pedido(v_peca.pedido_id);
end;
$$;
revoke execute on function public.cancelar_peca(uuid) from public, anon;
grant execute on function public.cancelar_peca(uuid) to authenticated;

-- Cancela o pedido: peças ainda abertas são canceladas (estorno); as concluídas ficam.
create or replace function public.cancelar_pedido(p_pedido uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_pedido  public.pedidos;
  r         record;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para cancelar pedidos.' using errcode = '42501';
  end if;
  select * into v_pedido from public.pedidos where id = p_pedido and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_pedido.estado in ('concluido', 'cancelado') then
    raise exception 'Este pedido já está encerrado.' using errcode = 'P0001';
  end if;
  for r in select id from public.pecas where pedido_id = p_pedido and status not in ('concluida', 'cancelada') loop
    perform app.cancelar_peca_interna(r.id);
  end loop;
  update public.pedidos set estado = case
      when exists (select 1 from public.pecas where pedido_id = p_pedido and status = 'concluida') then 'concluido'
      else 'cancelado'
    end
  where id = p_pedido;
end;
$$;
revoke execute on function public.cancelar_pedido(uuid) from public, anon;
grant execute on function public.cancelar_pedido(uuid) to authenticated;
