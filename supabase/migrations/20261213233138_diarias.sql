-- Agenda de diária (Audiovisual): cliente ou atendimento pede um dia da equipe de filmagem.
-- * Se o contrato do cliente prevê diárias (item de serviço com medida "diária") e ainda há saldo no
--   período, a diária sai "pelo contrato". Sem saldo, quem pede escolhe: contratar direto (avulsa) ou
--   diária adicional; nos dois casos a agência confirma o valor.
-- * A agência confirma ou recusa, marca como realizada e registra as despesas de cada diária
--   (hospedagem, alimentação, transporte etc.) para o relatório de despesas.
-- Ninguém escreve direto nas tabelas: só as funções abaixo.

create table public.diarias (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  cliente_id     uuid not null,
  data           date not null,
  periodo        text not null default 'dia_inteiro' check (periodo in ('dia_inteiro', 'manha', 'tarde')),
  local          text not null check (char_length(btrim(local)) between 3 and 200),
  descricao      text not null check (char_length(btrim(descricao)) between 5 and 1000),
  cobertura      text not null check (cobertura in ('contrato', 'direto', 'adicional')),
  contrato_item_id uuid,
  valor          numeric(12, 2) check (valor >= 0),
  status         text not null default 'solicitada'
                 check (status in ('solicitada', 'confirmada', 'recusada', 'realizada', 'cancelada')),
  nota           text check (nota is null or char_length(nota) <= 1000),
  decidida_por   uuid,
  decidida_em    timestamptz,
  solicitada_por_cliente boolean not null default false,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, contrato_item_id) references public.contrato_itens (agencia_id, id),
  constraint diaria_contrato_tem_item check ((cobertura = 'contrato') = (contrato_item_id is not null))
);
create index diarias_agencia_data on public.diarias (agencia_id, data);
create index diarias_cliente on public.diarias (agencia_id, cliente_id, data);
create trigger diarias_atualizado_em before update on public.diarias
  for each row execute function app.tocar_atualizado_em();

create table public.diaria_despesas (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  diaria_id      uuid not null,
  categoria      text not null check (categoria in
                   ('hospedagem', 'alimentacao', 'transporte', 'combustivel', 'equipamento', 'freelancer', 'outros')),
  descricao      text not null check (char_length(btrim(descricao)) between 2 and 200),
  valor          numeric(12, 2) not null check (valor >= 0),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, diaria_id) references public.diarias (agencia_id, id)
);
create index diaria_despesas_diaria on public.diaria_despesas (agencia_id, diaria_id);
create trigger diaria_despesas_atualizado_em before update on public.diaria_despesas
  for each row execute function app.tocar_atualizado_em();

alter table public.diarias enable row level security;
alter table public.diaria_despesas enable row level security;
revoke all on public.diarias, public.diaria_despesas from anon, authenticated;
grant select on public.diarias, public.diaria_despesas to authenticated;

-- Equipe vê as diárias dos clientes que atende; o cliente, as da própria empresa.
create policy diarias_ver on public.diarias for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or cliente_id in (select app.meus_clientes())
    )
  );

-- Despesas são custo interno: só a equipe com acesso a contratos (o cliente nunca vê).
create policy diaria_despesas_ver on public.diaria_despesas for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and (select app.sou_equipe())
    and (select app.posso('contratos.ver'))
    and diaria_id in (select d.id from public.diarias d)
  );

-- Novo tipo de aviso.
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria'));

-- Saldo de diárias do contrato do cliente para uma data (um item por contrato ativo com diárias).
create or replace function app.saldo_diarias(p_agencia uuid, p_cliente uuid, p_data date)
returns table (contrato_item_id uuid, quantidade integer, usadas integer)
language sql
stable
security definer
set search_path = ''
as $$
  select ci.id, ci.quantidade,
    (select count(*)::integer from public.diarias d
      where d.agencia_id = p_agencia and d.cliente_id = p_cliente and d.contrato_item_id = ci.id
        and d.excluido_em is null and d.status in ('solicitada', 'confirmada', 'realizada')
        and case ci.periodicidade
              when 'mensal' then date_trunc('month', d.data) = date_trunc('month', p_data)
              when 'vigencia' then d.data between c.vigencia_inicio and coalesce(c.vigencia_fim, 'infinity'::date)
              else true
            end)
  from public.contrato_itens ci
  join public.contratos c on c.agencia_id = ci.agencia_id and c.id = ci.contrato_id
  left join public.formatos f on f.agencia_id = ci.agencia_id and f.id = ci.formato_id
  join public.servicos s on s.agencia_id = ci.agencia_id and s.id = coalesce(ci.servico_id, f.servico_id)
  where ci.agencia_id = p_agencia and c.cliente_id = p_cliente
    and c.status = 'ativo' and c.excluido_em is null and ci.excluido_em is null
    and s.medida = 'diaria'
    and p_data >= c.vigencia_inicio and p_data <= coalesce(c.vigencia_fim, 'infinity'::date)
  order by ci.criado_em;
$$;
revoke execute on function app.saldo_diarias(uuid, uuid, date) from public, anon, authenticated;

-- Quanto o cliente ainda tem de diárias no contrato para a data (a tela usa para avisar antes de pedir).
create or replace function public.saldo_de_diarias(p_cliente uuid, p_data date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  if not (p_cliente in (select app.meus_clientes()) or (app.sou_equipe() and p_cliente in (select app.clientes_da_equipe()))) then
    raise exception 'Sem acesso a este cliente.' using errcode = '42501';
  end if;
  return coalesce((select sum(greatest(quantidade - usadas, 0))::integer
                   from app.saldo_diarias(v_agencia, p_cliente, p_data)), 0);
end;
$$;
revoke execute on function public.saldo_de_diarias(uuid, date) from public, anon;
grant execute on function public.saldo_de_diarias(uuid, date) to authenticated;

-- Avisa quem tria pedidos (dono, gestores, atendimento) ou uma pessoa específica.
create or replace function app.avisar_diaria(p_agencia uuid, p_cliente uuid, p_titulo text, p_texto text, p_para uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quem uuid;
begin
  if p_para is not null then
    perform app.notificar(p_agencia, p_para, 'diaria', p_titulo, p_texto, null, null, null);
    update public.notificacoes set cliente_id = p_cliente
      where agencia_id = p_agencia and pessoa_id = p_para and tipo = 'diaria' and cliente_id is null
        and criado_em > now() - interval '5 seconds';
    return;
  end if;
  for v_quem in
    select m.pessoa_id
    from public.membros m
    join public.cargos ca on ca.id = m.cargo_id
    where m.agencia_id = p_agencia and m.ativo and m.excluido_em is null
      and ca.tipo = 'equipe'
      and (ca.chave = 'dono' or 'pedidos.triar' = any (ca.permissoes))
  loop
    insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id, criado_por)
    values (p_agencia, v_quem, 'diaria', left(p_titulo, 200), left(p_texto, 500), p_cliente, auth.uid());
  end loop;
end;
$$;
revoke execute on function app.avisar_diaria(uuid, uuid, text, text, uuid) from public, anon, authenticated;

-- Pede uma diária. Cliente (com "pode solicitar") ou equipe que cria pedidos.
create or replace function public.solicitar_diaria(
  p_cliente uuid, p_data date, p_periodo text, p_local text, p_descricao text, p_cobertura_sem_saldo text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_equipe  boolean;
  v_local   text := btrim(coalesce(p_local, ''));
  v_desc    text := btrim(coalesce(p_descricao, ''));
  v_item    uuid;
  v_cob     text;
  v_nome    text;
  v_id      uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  v_equipe := app.sou_equipe();
  if v_equipe then
    if not app.posso('pedidos.criar') or p_cliente not in (select app.clientes_da_equipe()) then
      raise exception 'Sem permissão para pedir diária deste cliente.' using errcode = '42501';
    end if;
  elsif not exists (
    select 1 from public.acessos_cliente a
    where a.pessoa_id = auth.uid() and a.cliente_id = p_cliente and a.agencia_id = v_agencia
      and a.pode_solicitar and a.excluido_em is null
  ) then
    raise exception 'Você não tem permissão para pedir diárias.' using errcode = '42501';
  end if;
  if p_data is null or p_data < app.hoje() then
    raise exception 'Escolha uma data a partir de hoje.' using errcode = '22023';
  end if;
  if p_periodo not in ('dia_inteiro', 'manha', 'tarde') then
    raise exception 'Escolha o período da diária.' using errcode = '22023';
  end if;
  if char_length(v_local) < 3 or char_length(v_local) > 200 then
    raise exception 'Informe o local da filmagem (de 3 a 200 letras).' using errcode = '22023';
  end if;
  if char_length(v_desc) < 5 or char_length(v_desc) > 1000 then
    raise exception 'Descreva o que será filmado (de 5 a 1.000 letras).' using errcode = '22023';
  end if;
  if (select count(*) from public.diarias
      where agencia_id = v_agencia and criado_por = auth.uid() and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'Você já pediu muitas diárias hoje. Fale com a agência.' using errcode = 'P0001';
  end if;

  select s.contrato_item_id into v_item
  from app.saldo_diarias(v_agencia, p_cliente, p_data) s
  where s.quantidade - s.usadas > 0
  limit 1;

  if v_item is not null then
    v_cob := 'contrato';
  else
    if p_cobertura_sem_saldo not in ('direto', 'adicional') then
      raise exception 'SEM_SALDO: o contrato não tem diária disponível nesta data. Escolha contratar direto ou diária adicional.'
        using errcode = 'P0001';
    end if;
    v_cob := p_cobertura_sem_saldo;
  end if;

  insert into public.diarias (agencia_id, cliente_id, data, periodo, local, descricao, cobertura, contrato_item_id, solicitada_por_cliente)
  values (v_agencia, p_cliente, p_data, p_periodo, v_local, v_desc, v_cob, v_item, not v_equipe)
  returning id into v_id;

  select c.nome into v_nome from public.clientes c where c.agencia_id = v_agencia and c.id = p_cliente;
  perform app.avisar_diaria(
    v_agencia, p_cliente,
    'Nova diária pedida: ' || coalesce(v_nome, 'cliente') || ' em ' || to_char(p_data, 'DD/MM/YYYY'),
    v_local || ' · ' || case v_cob when 'contrato' then 'pelo contrato' when 'direto' then 'contratar direto' else 'diária adicional' end,
    null
  );
  return v_id;
end;
$$;
revoke execute on function public.solicitar_diaria(uuid, date, text, text, text, text) from public, anon;
grant execute on function public.solicitar_diaria(uuid, date, text, text, text, text) to authenticated;

-- A agência confirma, recusa, marca como realizada ou cancela.
create or replace function public.decidir_diaria(p_id uuid, p_novo text, p_valor numeric, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_d       public.diarias;
  v_nota    text := nullif(btrim(coalesce(p_nota, '')), '');
  v_nome    text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para decidir diárias.' using errcode = '42501';
  end if;
  if p_novo not in ('confirmada', 'recusada', 'realizada', 'cancelada') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  if v_nota is not null and char_length(v_nota) > 1000 then
    raise exception 'A anotação ficou longa demais.' using errcode = '22023';
  end if;
  if p_valor is not null and p_valor < 0 then
    raise exception 'O valor não pode ser negativo.' using errcode = '22023';
  end if;
  select * into v_d from public.diarias
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found or v_d.cliente_id not in (select app.clientes_da_equipe()) then
    raise exception 'Diária não encontrada.' using errcode = 'P0001';
  end if;
  if not (
    (v_d.status = 'solicitada' and p_novo in ('confirmada', 'recusada', 'cancelada'))
    or (v_d.status = 'confirmada' and p_novo in ('realizada', 'cancelada'))
  ) then
    raise exception 'Esta diária não pode mudar de "%" para "%".', v_d.status, p_novo using errcode = 'P0001';
  end if;
  if p_novo = 'confirmada' and v_d.cobertura <> 'contrato' and p_valor is null then
    raise exception 'Informe o valor da diária antes de confirmar.' using errcode = '22023';
  end if;

  update public.diarias
     set status = p_novo, nota = coalesce(v_nota, nota),
         valor = case when p_novo = 'confirmada' and v_d.cobertura <> 'contrato' then p_valor else valor end,
         decidida_por = auth.uid(), decidida_em = now()
   where id = p_id;

  if p_novo in ('confirmada', 'recusada', 'cancelada') and v_d.criado_por is not null then
    select c.nome into v_nome from public.clientes c where c.agencia_id = v_agencia and c.id = v_d.cliente_id;
    perform app.avisar_diaria(
      v_agencia, v_d.cliente_id,
      'Diária de ' || to_char(v_d.data, 'DD/MM/YYYY') || ' ' ||
        case p_novo when 'confirmada' then 'confirmada' when 'recusada' then 'recusada' else 'cancelada' end,
      coalesce(v_nota, coalesce(v_nome, '')),
      v_d.criado_por
    );
  end if;
end;
$$;
revoke execute on function public.decidir_diaria(uuid, text, numeric, text) from public, anon;
grant execute on function public.decidir_diaria(uuid, text, numeric, text) to authenticated;

-- O cliente cancela uma diária que ainda não foi decidida.
create or replace function public.cancelar_diaria(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() or app.sou_equipe() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.diarias
     set status = 'cancelada', decidida_por = auth.uid(), decidida_em = now()
   where id = p_id and agencia_id = v_agencia and status = 'solicitada' and excluido_em is null
     and cliente_id in (select app.meus_clientes());
  if not found then
    raise exception 'Só dá para cancelar uma diária que a agência ainda não decidiu.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.cancelar_diaria(uuid) from public, anon;
grant execute on function public.cancelar_diaria(uuid) to authenticated;

-- Despesas de uma diária (equipe que tria pedidos registra; só quem vê contratos lê).
create or replace function public.registrar_despesa_diaria(p_diaria uuid, p_categoria text, p_descricao text, p_valor numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para registrar despesas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.diarias d
                 where d.id = p_diaria and d.agencia_id = v_agencia and d.excluido_em is null
                   and d.cliente_id in (select app.clientes_da_equipe())
                   and d.status in ('confirmada', 'realizada')) then
    raise exception 'Só diárias confirmadas ou realizadas recebem despesas.' using errcode = 'P0001';
  end if;
  if p_valor is null or p_valor < 0 or p_valor > 9999999 then
    raise exception 'Informe um valor válido.' using errcode = '22023';
  end if;
  insert into public.diaria_despesas (agencia_id, diaria_id, categoria, descricao, valor)
  values (v_agencia, p_diaria, p_categoria, btrim(coalesce(p_descricao, '')), p_valor)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.registrar_despesa_diaria(uuid, text, text, numeric) from public, anon;
grant execute on function public.registrar_despesa_diaria(uuid, text, text, numeric) to authenticated;

create or replace function public.remover_despesa_diaria(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para remover despesas.' using errcode = '42501';
  end if;
  update public.diaria_despesas set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null
     and diaria_id in (select d.id from public.diarias d where d.cliente_id in (select app.clientes_da_equipe()));
  if not found then
    raise exception 'Despesa não encontrada.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.remover_despesa_diaria(uuid) from public, anon;
grant execute on function public.remover_despesa_diaria(uuid) to authenticated;
