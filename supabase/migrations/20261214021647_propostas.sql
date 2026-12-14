-- Propostas dentro do Flow, etapa 1 (no modelo do "Vetor Digital Propostas" da Base44):
-- proposta com serviços e valores, condições de pagamento, status comercial, link público e
-- aprovação que vira cliente e contrato em rascunho.
--
-- * A proposta é de um prospecto (nome e contato) ou de um cliente que já existe.
-- * Cada item é um serviço da proposta: nome, etapa, prazo, valor, o que inclui e se é recorrência
--   mensal ou pagamento único. Pode apontar para um formato ou serviço do catálogo; esses itens
--   viram a franquia do contrato quando a proposta é aprovada.
-- * Status: rascunho, aguardando, enviada, em alteração, aprovada, recusada.
-- * Só a equipe com "propostas.editar" vê e mexe. O cliente abre a proposta pelo link público
--   (função proposta_publica, só leitura, só fora do rascunho). Toda escrita é por função; a
--   exclusão é lógica.

create table public.propostas (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  numero           integer not null,
  slug             text not null unique check (slug ~ '^[a-z0-9-]{8,80}$'),
  cliente_id       uuid,
  prospecto_nome   text check (prospecto_nome is null or char_length(btrim(prospecto_nome)) between 2 and 120),
  contato_nome     text check (contato_nome is null or char_length(contato_nome) <= 120),
  contato_email    text check (contato_email is null or char_length(contato_email) <= 160),
  contato_telefone text check (contato_telefone is null or char_length(contato_telefone) <= 30),
  titulo           text not null check (char_length(btrim(titulo)) between 2 and 160),
  introducao       text check (introducao is null or char_length(introducao) <= 4000),
  condicoes        text check (condicoes is null or char_length(condicoes) <= 4000),
  -- {avista:{ativo,detalhe}, parcelado:{ativo,parcelas,detalhe}, recorrente:{ativo,detalhe}}
  pagamento        jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(pagamento) = 'object' and char_length(pagamento::text) <= 6000),
  validade_ate     date,
  status           text not null default 'rascunho'
                   check (status in ('rascunho', 'aguardando', 'enviada', 'em_alteracao', 'aprovada', 'recusada')),
  enviada_em       timestamptz,
  decidida_em      timestamptz,
  decidida_por     uuid,
  motivo_recusa    text check (motivo_recusa is null or char_length(motivo_recusa) <= 1000),
  contrato_id      uuid,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  unique (agencia_id, id),
  unique (agencia_id, numero),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id),
  constraint proposta_tem_destinatario check (cliente_id is not null or prospecto_nome is not null)
);
create index propostas_agencia_status on public.propostas (agencia_id, status, atualizado_em desc);
create index propostas_cliente on public.propostas (agencia_id, cliente_id);

create or replace function app.numerar_proposta()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select coalesce(max(numero), 0) + 1 into new.numero from public.propostas where agencia_id = new.agencia_id;
  return new;
end;
$$;
revoke execute on function app.numerar_proposta() from public, anon, authenticated;
create trigger propostas_numero before insert on public.propostas
  for each row execute function app.numerar_proposta();
create trigger propostas_atualizado_em before update on public.propostas
  for each row execute function app.tocar_atualizado_em();

create table public.proposta_itens (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  proposta_id      uuid not null,
  ordem            integer not null default 0,
  titulo           text not null check (char_length(btrim(titulo)) between 2 and 160),
  descricao        text check (descricao is null or char_length(descricao) <= 2000),
  inclui           text[] not null default '{}'::text[] check (cardinality(inclui) <= 30),
  etapa            text check (etapa is null or char_length(etapa) <= 60),
  prazo            text check (prazo is null or char_length(prazo) <= 60),
  incluido         boolean not null default true, -- entra no total e no contrato
  formato_id       uuid,
  servico_id       uuid,
  quantidade       integer not null default 1 check (quantidade between 1 and 100000),
  -- mensal: recorrência todo mês; vigencia e avulso: pagamento único
  periodicidade    text not null default 'mensal' check (periodicidade in ('mensal', 'vigencia', 'avulso')),
  valor_unitario   numeric(12, 2) not null default 0 check (valor_unitario >= 0),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, proposta_id) references public.propostas (agencia_id, id),
  foreign key (agencia_id, formato_id) references public.formatos (agencia_id, id),
  foreign key (agencia_id, servico_id) references public.servicos (agencia_id, id),
  constraint proposta_item_formato_ou_servico check (formato_id is null or servico_id is null)
);
create index proposta_itens_proposta on public.proposta_itens (agencia_id, proposta_id);
create trigger proposta_itens_atualizado_em before update on public.proposta_itens
  for each row execute function app.tocar_atualizado_em();

-- O contrato lembra de qual proposta nasceu.
alter table public.contratos
  add constraint contratos_proposta_fk foreign key (agencia_id, proposta_id)
  references public.propostas (agencia_id, id);

alter table public.propostas enable row level security;
alter table public.proposta_itens enable row level security;
revoke all on public.propostas, public.proposta_itens from anon, authenticated;
grant select on public.propostas, public.proposta_itens to authenticated;

create policy propostas_ver on public.propostas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and (select app.sou_equipe())
    and (select app.posso('propostas.editar'))
  );
create policy proposta_itens_ver on public.proposta_itens for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and (select app.sou_equipe())
    and (select app.posso('propostas.editar'))
    and proposta_id in (select p.id from public.propostas p)
  );

-- Endereço do link: nome do destinatário + sufixo aleatório (não dá para adivinhar a próxima).
create or replace function app.slug_da_proposta(p_nome text)
returns text
language sql
volatile
set search_path = ''
as $$
  select coalesce(nullif(left(trim(both '-' from regexp_replace(
           lower(translate(coalesce(p_nome, ''),
             'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇç',
             'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCc')),
           '[^a-z0-9]+', '-', 'g')), 40), ''), 'proposta')
         || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
$$;
revoke execute on function app.slug_da_proposta(text) from public, anon, authenticated;

-- Itens: [{titulo, descricao, inclui[], etapa, prazo, incluido, formato_id, servico_id,
--          quantidade, periodicidade, valor_unitario}]
create or replace function app.gravar_itens_proposta(p_agencia uuid, p_proposta uuid, p_itens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item   jsonb;
  v_ordem  integer := 0;
  v_titulo text;
  v_inclui text[];
begin
  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_titulo := btrim(coalesce(v_item ->> 'titulo', ''));
    if char_length(v_titulo) not between 2 and 160 then
      raise exception 'Cada serviço precisa de um nome (de 2 a 160 letras).' using errcode = '22023';
    end if;
    select coalesce(array_agg(left(btrim(x), 200)) filter (where btrim(x) <> ''), '{}'::text[])
      into v_inclui
    from jsonb_array_elements_text(coalesce(v_item -> 'inclui', '[]'::jsonb)) x;
    insert into public.proposta_itens (agencia_id, proposta_id, ordem, titulo, descricao, inclui, etapa,
      prazo, incluido, formato_id, servico_id, quantidade, periodicidade, valor_unitario)
    values (p_agencia, p_proposta, v_ordem, v_titulo,
      nullif(btrim(coalesce(v_item ->> 'descricao', '')), ''), v_inclui,
      nullif(btrim(coalesce(v_item ->> 'etapa', '')), ''),
      nullif(btrim(coalesce(v_item ->> 'prazo', '')), ''),
      coalesce((v_item ->> 'incluido')::boolean, true),
      nullif(v_item ->> 'formato_id', '')::uuid, nullif(v_item ->> 'servico_id', '')::uuid,
      coalesce(nullif(v_item ->> 'quantidade', '')::integer, 1),
      coalesce(nullif(v_item ->> 'periodicidade', ''), 'mensal'),
      coalesce(nullif(v_item ->> 'valor_unitario', '')::numeric, 0));
    v_ordem := v_ordem + 1;
  end loop;
end;
$$;
revoke execute on function app.gravar_itens_proposta(uuid, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Criar e editar. Enquanto não for aprovada ou recusada, a proposta pode ser editada.
-- ---------------------------------------------------------------------------------------------
create or replace function public.salvar_proposta(
  p_id uuid, p_cliente uuid, p_prospecto text, p_contato_nome text, p_contato_email text,
  p_contato_telefone text, p_titulo text, p_introducao text, p_condicoes text, p_validade date,
  p_pagamento jsonb, p_itens jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid := p_id;
  v_status  text;
  v_prosp   text := nullif(btrim(coalesce(p_prospecto, '')), '');
  v_nome    text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para editar propostas.' using errcode = '42501';
  end if;
  if p_cliente is not null and p_cliente not in (select app.clientes_da_equipe()) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0001';
  end if;
  if p_cliente is null and v_prosp is null then
    raise exception 'Informe o nome da empresa ou escolha um cliente.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_titulo, ''))) not between 2 and 160 then
    raise exception 'Dê um título à proposta (de 2 a 160 letras).' using errcode = '22023';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 40 then
    raise exception 'Serviços inválidos (até 40).' using errcode = '22023';
  end if;
  if p_pagamento is not null and jsonb_typeof(p_pagamento) <> 'object' then
    raise exception 'Condições de pagamento inválidas.' using errcode = '22023';
  end if;

  if v_id is null then
    select c.nome into v_nome from public.clientes c where c.agencia_id = v_agencia and c.id = p_cliente;
    insert into public.propostas (agencia_id, slug, cliente_id, prospecto_nome, contato_nome, contato_email,
      contato_telefone, titulo, introducao, condicoes, pagamento, validade_ate)
    values (v_agencia, app.slug_da_proposta(coalesce(v_nome, v_prosp)), p_cliente,
      case when p_cliente is null then v_prosp end,
      nullif(btrim(coalesce(p_contato_nome, '')), ''), nullif(btrim(coalesce(p_contato_email, '')), ''),
      nullif(btrim(coalesce(p_contato_telefone, '')), ''), btrim(p_titulo),
      nullif(btrim(coalesce(p_introducao, '')), ''), nullif(btrim(coalesce(p_condicoes, '')), ''),
      coalesce(p_pagamento, '{}'::jsonb), p_validade)
    returning id into v_id;
  else
    select status into v_status from public.propostas
      where id = v_id and agencia_id = v_agencia and excluido_em is null for update;
    if not found then
      raise exception 'Proposta não encontrada.' using errcode = 'P0001';
    end if;
    if v_status in ('aprovada', 'recusada') then
      raise exception 'Proposta já decidida não pode ser editada. Reabra a recusada para editar.' using errcode = 'P0001';
    end if;
    update public.propostas
       set cliente_id = p_cliente,
           prospecto_nome = case when p_cliente is null then v_prosp end,
           contato_nome = nullif(btrim(coalesce(p_contato_nome, '')), ''),
           contato_email = nullif(btrim(coalesce(p_contato_email, '')), ''),
           contato_telefone = nullif(btrim(coalesce(p_contato_telefone, '')), ''),
           titulo = btrim(p_titulo),
           introducao = nullif(btrim(coalesce(p_introducao, '')), ''),
           condicoes = nullif(btrim(coalesce(p_condicoes, '')), ''),
           pagamento = coalesce(p_pagamento, '{}'::jsonb),
           validade_ate = p_validade
     where id = v_id;
    update public.proposta_itens set excluido_em = now()
     where proposta_id = v_id and agencia_id = v_agencia and excluido_em is null;
  end if;

  perform app.gravar_itens_proposta(v_agencia, v_id, p_itens);
  return v_id;
exception
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Confira os valores e quantidades dos serviços.' using errcode = '22023';
  when foreign_key_violation then
    raise exception 'O formato ou serviço escolhido não existe.' using errcode = 'P0001';
  when check_violation then
    raise exception 'Confira os serviços: quantidade, periodicidade, valor e tamanho dos textos.' using errcode = '22023';
end;
$$;
revoke execute on function public.salvar_proposta(uuid, uuid, text, text, text, text, text, text, text, date, jsonb, jsonb)
  from public, anon;
grant execute on function public.salvar_proposta(uuid, uuid, text, text, text, text, text, text, text, date, jsonb, jsonb)
  to authenticated;

-- Muda o status comercial (rascunho, aguardando, enviada, em alteração). Aprovar e recusar
-- passam por decidir_proposta. Reabre uma recusada voltando para um desses status.
create or replace function public.mudar_status_proposta(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_p       public.propostas;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para editar propostas.' using errcode = '42501';
  end if;
  if p_status not in ('rascunho', 'aguardando', 'enviada', 'em_alteracao') then
    raise exception 'Status inválido.' using errcode = '22023';
  end if;
  select * into v_p from public.propostas
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = 'P0001';
  end if;
  if v_p.status = 'aprovada' then
    raise exception 'Proposta aprovada não volta atrás: o contrato já foi criado.' using errcode = 'P0001';
  end if;
  if p_status in ('enviada', 'aguardando') then
    if not exists (select 1 from public.proposta_itens where proposta_id = p_id and agencia_id = v_agencia and excluido_em is null) then
      raise exception 'Inclua pelo menos um serviço antes de enviar.' using errcode = 'P0001';
    end if;
    if v_p.validade_ate is null or v_p.validade_ate < app.hoje() then
      raise exception 'Informe uma validade a partir de hoje.' using errcode = '22023';
    end if;
  end if;
  update public.propostas
     set status = p_status,
         enviada_em = case when p_status = 'enviada' and enviada_em is null then now() else enviada_em end,
         decidida_em = null, decidida_por = null, motivo_recusa = null
   where id = p_id;
end;
$$;
revoke execute on function public.mudar_status_proposta(uuid, text) from public, anon;
grant execute on function public.mudar_status_proposta(uuid, text) to authenticated;

-- Aprovar ou recusar. Aprovar cria o cliente (se ainda era prospecto) e o contrato em rascunho,
-- com os serviços vinculados a formato ou serviço já como franquia.
create or replace function public.decidir_proposta(p_id uuid, p_decisao text, p_motivo text, p_vigencia_inicio date)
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
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para decidir propostas.' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovada', 'recusada') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  select * into v_p from public.propostas
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = 'P0001';
  end if;
  if v_p.status in ('aprovada', 'recusada') then
    raise exception 'Esta proposta já foi decidida.' using errcode = 'P0001';
  end if;

  if p_decisao = 'recusada' then
    update public.propostas
       set status = 'recusada', decidida_em = now(), decidida_por = auth.uid(),
           motivo_recusa = nullif(btrim(coalesce(p_motivo, '')), '')
     where id = p_id;
    return jsonb_build_object('cliente_id', v_p.cliente_id, 'contrato_id', null);
  end if;

  if not app.posso('contratos.editar') then
    raise exception 'Aprovar cria o contrato: peça a quem pode editar contratos.' using errcode = '42501';
  end if;
  if v_p.validade_ate is not null and v_p.validade_ate < app.hoje() then
    raise exception 'A validade da proposta já passou. Atualize a validade antes de aprovar.' using errcode = 'P0001';
  end if;

  -- cliente: o que já existe passa a ativo; o prospecto vira cliente (com o contato, se informado)
  v_cliente := v_p.cliente_id;
  if v_cliente is null then
    insert into public.clientes (agencia_id, nome, status)
    values (v_agencia, v_p.prospecto_nome, 'ativo')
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
     set status = 'aprovada', decidida_em = now(), decidida_por = auth.uid(),
         cliente_id = v_cliente, contrato_id = v_contrato, prospecto_nome = null
   where id = p_id;
  return jsonb_build_object('cliente_id', v_cliente, 'contrato_id', v_contrato);
end;
$$;
revoke execute on function public.decidir_proposta(uuid, text, text, date) from public, anon;
grant execute on function public.decidir_proposta(uuid, text, text, date) to authenticated;

-- Duplicar: cópia em rascunho para outro destinatário (prospecto novo), com os mesmos serviços.
create or replace function public.duplicar_proposta(p_id uuid, p_prospecto text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_p       public.propostas;
  v_nome    text := nullif(btrim(coalesce(p_prospecto, '')), '');
  v_novo    uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para editar propostas.' using errcode = '42501';
  end if;
  if v_nome is null or char_length(v_nome) not between 2 and 120 then
    raise exception 'Informe o nome da empresa da cópia (de 2 a 120 letras).' using errcode = '22023';
  end if;
  select * into v_p from public.propostas
    where id = p_id and agencia_id = v_agencia and excluido_em is null;
  if not found then
    raise exception 'Proposta não encontrada.' using errcode = 'P0001';
  end if;
  insert into public.propostas (agencia_id, slug, prospecto_nome, titulo, introducao, condicoes, pagamento, validade_ate)
  values (v_agencia, app.slug_da_proposta(v_nome), v_nome, v_p.titulo, v_p.introducao, v_p.condicoes,
    v_p.pagamento, null)
  returning id into v_novo;
  insert into public.proposta_itens (agencia_id, proposta_id, ordem, titulo, descricao, inclui, etapa, prazo,
    incluido, formato_id, servico_id, quantidade, periodicidade, valor_unitario)
  select agencia_id, v_novo, ordem, titulo, descricao, inclui, etapa, prazo, incluido, formato_id,
    servico_id, quantidade, periodicidade, valor_unitario
  from public.proposta_itens
  where proposta_id = p_id and agencia_id = v_agencia and excluido_em is null;
  return v_novo;
end;
$$;
revoke execute on function public.duplicar_proposta(uuid, text) from public, anon;
grant execute on function public.duplicar_proposta(uuid, text) to authenticated;

-- Exclusão lógica (proposta aprovada fica: o contrato aponta para ela).
create or replace function public.excluir_proposta(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para excluir propostas.' using errcode = '42501';
  end if;
  update public.propostas set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null and status <> 'aprovada';
  if not found then
    raise exception 'Proposta não encontrada ou já aprovada.' using errcode = 'P0001';
  end if;
  update public.proposta_itens set excluido_em = now()
   where proposta_id = p_id and agencia_id = v_agencia and excluido_em is null;
end;
$$;
revoke execute on function public.excluir_proposta(uuid) from public, anon;
grant execute on function public.excluir_proposta(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Link público: o cliente abre a proposta sem login. Só leitura, só fora do rascunho, e só os
-- dados da apresentação (nada interno: ids, contatos, motivo de recusa).
-- ---------------------------------------------------------------------------------------------
create or replace function public.proposta_publica(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p public.propostas;
begin
  select p.* into v_p
  from public.propostas p
  join public.agencias a on a.id = p.agencia_id
  where p.slug = p_slug and p.excluido_em is null and p.status <> 'rascunho' and a.status = 'ativa';
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'agencia_id', v_p.agencia_id,
    'numero', v_p.numero,
    'titulo', v_p.titulo,
    'destinatario', coalesce(v_p.prospecto_nome, (select c.nome from public.clientes c
                      where c.agencia_id = v_p.agencia_id and c.id = v_p.cliente_id)),
    'agencia', (select a.nome from public.agencias a where a.id = v_p.agencia_id),
    'status', v_p.status,
    'introducao', v_p.introducao,
    'condicoes', v_p.condicoes,
    'pagamento', v_p.pagamento,
    'validade_ate', v_p.validade_ate,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'titulo', i.titulo, 'descricao', i.descricao, 'inclui', to_jsonb(i.inclui), 'etapa', i.etapa,
        'prazo', i.prazo, 'incluido', i.incluido, 'quantidade', i.quantidade,
        'periodicidade', i.periodicidade, 'valor_unitario', i.valor_unitario) order by i.ordem)
      from public.proposta_itens i
      where i.agencia_id = v_p.agencia_id and i.proposta_id = v_p.id and i.excluido_em is null
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.proposta_publica(text) from public;
grant execute on function public.proposta_publica(text) to anon, authenticated;
