-- Tipos de peça: Social Media, Design (digital, impresso ou ambos), Vídeo e Outros.
-- O formato do catálogo diz o tipo padrão; o cliente marca o que precisa no pedido (entre o que o
-- contrato já tem, ou "outro"); o atendimento confirma o tipo de cada peça na triagem.

alter table public.formatos
  add column tipo_peca text not null default 'outros' check (tipo_peca in ('social', 'design', 'video', 'outros'));
create or replace function app.tipo_peca_do_nome(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(p_nome) ~ '(motion|audiovisual|filme|vídeo|video)' then 'video'
    when lower(p_nome) ~ '(design|branding|site|impress|arte)' then 'design'
    when lower(p_nome) ~ '(post|carrossel|reels|stories|story|inbound|anúncio|anuncio|social)' then 'social'
    else 'outros'
  end;
$$;
revoke execute on function app.tipo_peca_do_nome(text) from public, anon, authenticated;

update public.formatos set tipo_peca = app.tipo_peca_do_nome(nome);

-- formato novo sem tipo escolhido: o tipo sai do nome (a agência ajusta em Configurações → Formatos)
create or replace function app.formatos_tipo_padrao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tipo_peca = 'outros' then
    new.tipo_peca := app.tipo_peca_do_nome(new.nome);
  end if;
  return new;
end;
$$;
create trigger formatos_tipo_padrao before insert on public.formatos
  for each row execute function app.formatos_tipo_padrao();
grant insert (tipo_peca) on public.formatos to authenticated;
grant update (tipo_peca) on public.formatos to authenticated;

alter table public.pecas
  add column tipo text not null default 'social'
    check (tipo in ('social', 'design_digital', 'design_impresso', 'design_ambos', 'video', 'outros'));
update public.pecas p set tipo = case f.tipo_peca
  when 'social' then 'social' when 'design' then 'design_digital' when 'video' then 'video' else 'outros' end
from public.formatos f where f.id = p.formato_id and f.agencia_id = p.agencia_id;

alter table public.pedidos
  add column tipos_solicitados text[] not null default '{}'
    check (tipos_solicitados <@ array['social', 'design_digital', 'design_impresso', 'design_ambos', 'video', 'outros']),
  add column tipo_outro text check (tipo_outro is null or char_length(tipo_outro) <= 200);

-- tipos que o contrato ativo do cliente já cobre (o cliente só vê o que contratou, mais "outro formato")
create or replace function public.tipos_do_contrato(p_cliente uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct f.tipo_peca order by f.tipo_peca), '{}')
  from public.contratos c
  join public.contrato_itens i on i.contrato_id = c.id and i.agencia_id = c.agencia_id and i.excluido_em is null
  join public.formatos f on f.agencia_id = i.agencia_id and f.excluido_em is null and f.ativo
    and (f.id = i.formato_id or (i.formato_id is null and f.servico_id = i.servico_id))
  where c.agencia_id = app.agencia_ativa() and c.cliente_id = p_cliente
    and c.status = 'ativo' and c.excluido_em is null
    and (
      p_cliente in (select app.meus_clientes())
      or (app.sou_equipe() and p_cliente in (select app.clientes_da_equipe()))
    );
$$;
revoke execute on function public.tipos_do_contrato(uuid) from public, anon;
grant execute on function public.tipos_do_contrato(uuid) to authenticated;

drop function public.solicitar_pedido(uuid, text, text, text, date, text[]);

create or replace function public.solicitar_pedido(
  p_cliente uuid,
  p_titulo text,
  p_briefing text,
  p_objetivo text,
  p_prazo_desejado date,
  p_links text[],
  p_tipos text[] default '{}',
  p_tipo_outro text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_titulo  text := btrim(coalesce(p_titulo, ''));
  v_texto   text := btrim(coalesce(p_briefing, ''));
  v_obj     text := nullif(btrim(coalesce(p_objetivo, '')), '');
  v_url     text;
  v_pedido  uuid;
  v_n       integer := 0;
  v_tipos   text[] := coalesce(p_tipos, '{}');
  v_outro   text := nullif(btrim(coalesce(p_tipo_outro, '')), '');
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() or app.sou_equipe() then
    raise exception 'Só o cliente faz pedidos pelo portal.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.acessos_cliente a
    where a.pessoa_id = auth.uid() and a.cliente_id = p_cliente and a.agencia_id = v_agencia
      and a.pode_solicitar and a.excluido_em is null
  ) then
    raise exception 'Você não tem permissão para fazer pedidos.' using errcode = '42501';
  end if;
  if length(v_titulo) < 2 or length(v_titulo) > 120 then
    raise exception 'Dê um título ao pedido (de 2 a 120 letras).' using errcode = '22023';
  end if;
  if length(v_texto) < 10 or length(v_texto) > 4000 then
    raise exception 'Descreva o que você precisa (de 10 a 4.000 letras).' using errcode = '22023';
  end if;
  if v_obj is not null and length(v_obj) > 1000 then
    raise exception 'O objetivo ficou longo demais (máximo 1.000 letras).' using errcode = '22023';
  end if;
  if p_prazo_desejado is not null and p_prazo_desejado < app.hoje() then
    raise exception 'O prazo sugerido já passou.' using errcode = '22023';
  end if;
  if not (v_tipos <@ array['social', 'design_digital', 'design_impresso', 'design_ambos', 'video', 'outros']) then
    raise exception 'Tipo de peça inválido.' using errcode = '22023';
  end if;
  if v_outro is not null and length(v_outro) > 200 then
    raise exception 'Descreva o outro formato em até 200 letras.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_links), 0) > 10 then
    raise exception 'Use no máximo 10 links.' using errcode = '22023';
  end if;
  if (select count(*) from public.pedidos
      where criado_por = auth.uid() and origem = 'portal' and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'Você já enviou muitos pedidos hoje. Fale com a agência.' using errcode = 'P0001';
  end if;

  insert into public.pedidos (agencia_id, cliente_id, titulo, briefing, objetivo, origem, prazo_sugerido, prazo_situacao, tipos_solicitados, tipo_outro)
  values (v_agencia, p_cliente, v_titulo, v_texto, v_obj, 'portal', p_prazo_desejado,
          case when p_prazo_desejado is null then null else 'aguardando' end, v_tipos, v_outro)
  returning id into v_pedido;

  foreach v_url in array coalesce(p_links, '{}') loop
    v_url := btrim(v_url);
    continue when v_url = '';
    if v_url !~* '^https?://[^[:space:]]+$' or length(v_url) > 2000 then
      raise exception 'Este link não parece válido: %.', left(v_url, 60) using errcode = '22023';
    end if;
    v_n := v_n + 1;
    insert into public.referencias (agencia_id, cliente_id, pedido_id, tipo, titulo, url)
    values (v_agencia, p_cliente, v_pedido, 'link', left(regexp_replace(v_url, '^https?://([^/?#]+).*$', '\1'), 200), v_url);
  end loop;

  return v_pedido;
end;
$$;
revoke execute on function public.solicitar_pedido(uuid, text, text, text, date, text[], text[], text) from public, anon;
grant execute on function public.solicitar_pedido(uuid, text, text, text, date, text[], text[], text) to authenticated;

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
  v_tipo    text;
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

    -- tipo da peça: o que o atendimento confirmou na triagem (ou o padrão do formato)
    v_tipo := coalesce(nullif(btrim(e ->> 'tipo'), ''), case v_formato.tipo_peca
      when 'social' then 'social' when 'design' then 'design_digital' when 'video' then 'video' else 'outros' end);
    if v_tipo not in ('social', 'design_digital', 'design_impresso', 'design_ambos', 'video', 'outros') then
      raise exception 'Tipo de peça inválido.' using errcode = '22023';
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
        (agencia_id, cliente_id, pedido_id, formato_id, contrato_item_id, marca_id, titulo, plataforma, data_publicacao, competencia, tipo)
      values (v_agencia, v_pedido.cliente_id, v_pedido.id, v_formato.id, v_item.id, v_marca, left(v_titulo, 160),
              nullif(btrim(e ->> 'plataforma'), ''), v_data, v_comp, v_tipo)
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
