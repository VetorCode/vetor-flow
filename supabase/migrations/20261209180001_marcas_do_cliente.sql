-- Marcas dentro do cliente (ex.: Araguaia, VIG Sementes, Baia Nutrição).
-- * cada item do contrato pode ser de uma marca (limite por marca); sem marca = o cliente todo;
-- * a peça nasce com a marca; cliente com marcas cadastradas exige a marca em toda peça;
-- * a franquia continua por item, então o consumo já sai por marca.

create table public.marcas (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  nome          text not null check (char_length(btrim(nome)) between 1 and 80),
  cor           text check (cor ~ '^#[0-9a-fA-F]{6}$'),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, id, cliente_id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create unique index marcas_nome_unico on public.marcas (cliente_id, lower(btrim(nome))) where excluido_em is null;
create index marcas_cliente on public.marcas (agencia_id, cliente_id) where excluido_em is null;
create trigger marcas_atualizado_em before update on public.marcas
  for each row execute function app.tocar_atualizado_em();

alter table public.marcas enable row level security;
revoke all on public.marcas from anon, authenticated;
grant select, insert on public.marcas to authenticated;
grant update (nome, cor, excluido_em) on public.marcas to authenticated;

create policy marcas_ver on public.marcas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      (select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe())
      or cliente_id in (select app.meus_clientes_contrato())
    )
  );
create policy marcas_criar on public.marcas for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy marcas_editar on public.marcas for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()));

-- item do contrato por marca (a marca precisa ser do mesmo cliente do contrato)
alter table public.contrato_itens add column marca_id uuid;
alter table public.contrato_itens
  add foreign key (agencia_id, marca_id) references public.marcas (agencia_id, id);
create index contrato_itens_marca on public.contrato_itens (marca_id) where marca_id is not null;

create or replace function app.marca_do_cliente_do_contrato()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.marca_id is not null and not exists (
    select 1 from public.marcas m
    join public.contratos c on c.id = new.contrato_id and c.agencia_id = m.agencia_id
    where m.id = new.marca_id and m.agencia_id = new.agencia_id and m.cliente_id = c.cliente_id
  ) then
    raise exception 'A marca precisa ser do mesmo cliente do contrato.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger contrato_itens_marca_do_cliente before insert or update of marca_id on public.contrato_itens
  for each row execute function app.marca_do_cliente_do_contrato();

alter table public.pecas add column marca_id uuid;
alter table public.pecas
  add foreign key (agencia_id, marca_id, cliente_id) references public.marcas (agencia_id, id, cliente_id);
create index pecas_marca on public.pecas (marca_id) where marca_id is not null;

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
  v_marca   uuid;
  v_marca_nome text;
  v_exige_marca boolean;
  v_total   integer := 0;
  v_msg     text;
  n         integer;
begin
  if auth.uid() is null or v_agencia is null or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para triar pedidos.' using errcode = '42501';
  end if;

  select * into v_pedido from public.pedidos
  where id = p_pedido and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe())
  for update;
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

  -- cliente com marcas cadastradas: toda peça diz a que marca pertence
  select exists (
    select 1 from public.marcas m
    where m.agencia_id = v_agencia and m.cliente_id = v_pedido.cliente_id and m.excluido_em is null
  ) into v_exige_marca;

  for e in select * from jsonb_array_elements(p_pecas) loop
    v_qtd := coalesce((e ->> 'quantidade')::integer, 1);
    if v_qtd not between 1 and 50 then
      raise exception 'Quantidade por linha: de 1 a 50.' using errcode = '22023';
    end if;
    v_data := nullif(e ->> 'data_publicacao', '')::date;

    v_marca := nullif(e ->> 'marca_id', '')::uuid;
    v_marca_nome := null;
    if v_marca is not null then
      select m.nome into v_marca_nome from public.marcas m
      where m.id = v_marca and m.agencia_id = v_agencia and m.cliente_id = v_pedido.cliente_id and m.excluido_em is null;
      if not found then
        raise exception 'Marca não encontrada para este cliente.' using errcode = 'P0002';
      end if;
    elsif v_exige_marca then
      raise exception 'Escolha a marca de cada peça: este cliente tem marcas cadastradas.' using errcode = 'P0001';
    end if;

    select * into v_formato from public.formatos
    where id = (e ->> 'formato_id')::uuid and agencia_id = v_agencia and excluido_em is null and ativo;
    if not found then
      raise exception 'Formato não encontrado ou inativo.' using errcode = 'P0002';
    end if;

    select * into v_item from public.contrato_itens
    where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and formato_id = v_formato.id
      and marca_id is not distinct from v_marca
    order by criado_em limit 1;
    if not found then
      select * into v_item from public.contrato_itens
      where contrato_id = v_contrato.id and agencia_id = v_agencia and excluido_em is null and servico_id = v_formato.servico_id
        and marca_id is not distinct from v_marca
      order by criado_em limit 1;
    end if;
    if not found then
      raise exception 'O contrato não tem franquia para "%"%.', v_formato.nome,
        case when v_marca_nome is null then '' else ' da marca ' || v_marca_nome end using errcode = 'P0001';
    end if;

    perform 1 from public.contrato_itens where id = v_item.id for update;

    v_comp := coalesce(to_char(v_data, 'YYYY-MM'), v_pedido.mes_referencia, to_char(app.hoje(), 'YYYY-MM'));

    for n in 1..v_qtd loop
      v_titulo := coalesce(nullif(btrim(e ->> 'titulo'), ''), v_formato.nome);
      if v_qtd > 1 then
        v_titulo := v_titulo || ' ' || n || '/' || v_qtd;
      end if;

      insert into public.pecas
        (agencia_id, cliente_id, pedido_id, formato_id, contrato_item_id, marca_id, titulo, plataforma, data_publicacao, competencia)
      values (v_agencia, v_pedido.cliente_id, v_pedido.id, v_formato.id, v_item.id, v_marca, left(v_titulo, 160),
              nullif(btrim(e ->> 'plataforma'), ''), v_data, v_comp)
      returning id into v_peca;

      insert into public.consumos (agencia_id, contrato_item_id, peca_id, competencia, tipo, quantidade)
      values (v_agencia, v_item.id, v_peca, v_comp, 'reserva', 1);

      select s.excedente, s.excedente_autorizado into v_saldo
      from public.saldo_contrato s
      where s.contrato_item_id = v_item.id
        and s.competencia = case when v_item.periodicidade = 'mensal' then v_comp else 'vigencia' end;

      if v_saldo.excedente > v_saldo.excedente_autorizado then
        v_msg := case v_item.regra_excedente
          when 'bloquear' then format('A franquia de "%s"%s acabou e o contrato bloqueia excedente.', v_formato.nome, coalesce(' da marca ' || v_marca_nome, ''))
          when 'gerar_proposta' then format('A franquia de "%s"%s acabou. Gere uma proposta para o excedente.', v_formato.nome, coalesce(' da marca ' || v_marca_nome, ''))
          else format('A franquia de "%s"%s acabou. Peça a autorização do excedente na aba Contratos do cliente e tente de novo.', v_formato.nome, coalesce(' da marca ' || v_marca_nome, ''))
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

grant insert (marca_id) on public.contrato_itens to authenticated;
