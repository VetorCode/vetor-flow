-- Diárias · Etapa 1: despesas completas e diária só para quem tem Audiovisual no contrato.
--
-- 1) Só pede diária o cliente que tem Audiovisual (serviço com medida "diária") em contrato ativo.
-- 2) Despesas ganham as categorias Deslocamento e Materiais, fotos privadas (nota, painel do
--    carro antes/depois, foto adicional), localização (GPS) lida da foto e edição.
--    Fotos ficam no bucket privado "arquivos", em <agencia>/diarias/<cliente>/<diaria>/<arquivo>;
--    só quem vê contratos lê e só quem tria pedidos envia.

-- ---------------------------------------------------------------------------------------------
-- 1) Cliente com Audiovisual no contrato
-- ---------------------------------------------------------------------------------------------
create or replace function app.cliente_tem_audiovisual(p_agencia uuid, p_cliente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.contratos c
    join public.contrato_itens ci on ci.agencia_id = c.agencia_id and ci.contrato_id = c.id
    left join public.formatos f on f.agencia_id = ci.agencia_id and f.id = ci.formato_id
    join public.servicos s on s.agencia_id = ci.agencia_id and s.id = coalesce(ci.servico_id, f.servico_id)
    where c.agencia_id = p_agencia and c.cliente_id = p_cliente
      and c.status = 'ativo' and c.excluido_em is null and ci.excluido_em is null
      and s.medida = 'diaria'
      and coalesce(c.vigencia_fim, 'infinity'::date) >= app.hoje()
  );
$$;
revoke execute on function app.cliente_tem_audiovisual(uuid, uuid) from public, anon, authenticated;

-- Clientes (entre os que a pessoa enxerga) que podem pedir diária. A tela usa para montar a lista.
create or replace function public.clientes_com_audiovisual()
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() then
    return;
  end if;
  return query
    select c.id
    from public.clientes c
    where c.agencia_id = v_agencia and c.excluido_em is null
      and (
        (app.sou_equipe() and c.id in (select app.clientes_da_equipe()))
        or c.id in (select app.meus_clientes())
      )
      and app.cliente_tem_audiovisual(v_agencia, c.id);
end;
$$;
revoke execute on function public.clientes_com_audiovisual() from public, anon;
grant execute on function public.clientes_com_audiovisual() to authenticated;

-- Pedir diária: agora exige Audiovisual no contrato do cliente.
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
  if not app.cliente_tem_audiovisual(v_agencia, p_cliente) then
    raise exception 'Este cliente não tem Audiovisual no contrato. Inclua o serviço no contrato para agendar diárias.'
      using errcode = 'P0001';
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

-- ---------------------------------------------------------------------------------------------
-- 2) Despesas completas
-- ---------------------------------------------------------------------------------------------
alter table public.diaria_despesas drop constraint diaria_despesas_categoria_check;
alter table public.diaria_despesas add constraint diaria_despesas_categoria_check
  check (categoria in ('deslocamento', 'combustivel', 'hospedagem', 'alimentacao', 'materiais',
                       'transporte', 'equipamento', 'freelancer', 'outros'));

alter table public.diaria_despesas
  add column comprovante_caminho    text,
  add column painel_antes_caminho   text,
  add column painel_depois_caminho  text,
  add column foto_adicional_caminho text,
  add column gps_latitude           numeric(9, 6) check (gps_latitude between -90 and 90),
  add column gps_longitude          numeric(9, 6) check (gps_longitude between -180 and 180),
  add constraint diaria_despesas_gps_par check ((gps_latitude is null) = (gps_longitude is null));

-- O caminho precisa estar na pasta da própria diária (<agencia>/diarias/<cliente>/<diaria>/arquivo).
create or replace function app.caminho_da_diaria_ok(p_caminho text, p_prefixo text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_caminho is null
      or (left(p_caminho, length(p_prefixo)) = p_prefixo
          and length(p_caminho) > length(p_prefixo)
          and length(p_caminho) <= length(p_prefixo) + 240
          and position('/' in substr(p_caminho, length(p_prefixo) + 1)) = 0
          and position('..' in p_caminho) = 0);
$$;
revoke execute on function app.caminho_da_diaria_ok(text, text) from public, anon, authenticated;

-- Regras comuns de registrar e editar (devolve a mensagem do problema ou null).
create or replace function app.validar_despesa_diaria(
  p_agencia uuid, p_diaria uuid, p_categoria text, p_valor numeric,
  p_comprovante text, p_painel_antes text, p_painel_depois text, p_foto_adicional text,
  p_latitude numeric, p_longitude numeric
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prefixo text;
  v_cliente uuid;
begin
  if p_valor is null or p_valor < 0 or p_valor > 9999999 then
    return 'Informe um valor válido.';
  end if;
  if p_categoria not in ('deslocamento', 'combustivel', 'hospedagem', 'alimentacao', 'materiais',
                         'transporte', 'equipamento', 'freelancer', 'outros') then
    return 'Escolha a categoria da despesa.';
  end if;
  -- Painel do carro, foto adicional e localização só valem para deslocamento.
  if p_categoria <> 'deslocamento'
     and (p_painel_antes is not null or p_painel_depois is not null or p_foto_adicional is not null
          or p_latitude is not null or p_longitude is not null) then
    return 'Painel, foto adicional e localização são só para deslocamento.';
  end if;
  if (p_latitude is null) <> (p_longitude is null)
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    return 'Localização inválida.';
  end if;
  select cliente_id into v_cliente from public.diarias where id = p_diaria and agencia_id = p_agencia;
  v_prefixo := p_agencia::text || '/diarias/' || v_cliente::text || '/' || p_diaria::text || '/';
  if not (app.caminho_da_diaria_ok(p_comprovante, v_prefixo)
          and app.caminho_da_diaria_ok(p_painel_antes, v_prefixo)
          and app.caminho_da_diaria_ok(p_painel_depois, v_prefixo)
          and app.caminho_da_diaria_ok(p_foto_adicional, v_prefixo)) then
    return 'Foto inválida para esta diária.';
  end if;
  return null;
end;
$$;
revoke execute on function app.validar_despesa_diaria(uuid, uuid, text, numeric, text, text, text, text, numeric, numeric)
  from public, anon, authenticated;

-- Registrar: troca a versão antiga (4 argumentos) pela completa; as fotos são opcionais.
drop function public.registrar_despesa_diaria(uuid, text, text, numeric);
create or replace function public.registrar_despesa_diaria(
  p_diaria uuid, p_categoria text, p_descricao text, p_valor numeric,
  p_comprovante text default null, p_painel_antes text default null,
  p_painel_depois text default null, p_foto_adicional text default null,
  p_latitude numeric default null, p_longitude numeric default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid;
  v_erro    text;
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
  v_erro := app.validar_despesa_diaria(v_agencia, p_diaria, p_categoria, p_valor,
              p_comprovante, p_painel_antes, p_painel_depois, p_foto_adicional, p_latitude, p_longitude);
  if v_erro is not null then
    raise exception '%', v_erro using errcode = '22023';
  end if;
  insert into public.diaria_despesas (agencia_id, diaria_id, categoria, descricao, valor,
    comprovante_caminho, painel_antes_caminho, painel_depois_caminho, foto_adicional_caminho,
    gps_latitude, gps_longitude)
  values (v_agencia, p_diaria, p_categoria, btrim(coalesce(p_descricao, '')), p_valor,
    p_comprovante, p_painel_antes, p_painel_depois, p_foto_adicional, p_latitude, p_longitude)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.registrar_despesa_diaria(uuid, text, text, numeric, text, text, text, text, numeric, numeric)
  from public, anon;
grant execute on function public.registrar_despesa_diaria(uuid, text, text, numeric, text, text, text, text, numeric, numeric)
  to authenticated;

-- Editar: troca todos os campos da despesa (a tela reenvia as fotos que ficam).
create or replace function public.editar_despesa_diaria(
  p_id uuid, p_categoria text, p_descricao text, p_valor numeric,
  p_comprovante text default null, p_painel_antes text default null,
  p_painel_depois text default null, p_foto_adicional text default null,
  p_latitude numeric default null, p_longitude numeric default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_diaria  uuid;
  v_erro    text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para editar despesas.' using errcode = '42501';
  end if;
  select x.diaria_id into v_diaria
  from public.diaria_despesas x
  join public.diarias d on d.agencia_id = x.agencia_id and d.id = x.diaria_id
  where x.id = p_id and x.agencia_id = v_agencia and x.excluido_em is null
    and d.excluido_em is null and d.cliente_id in (select app.clientes_da_equipe())
    and d.status in ('confirmada', 'realizada');
  if v_diaria is null then
    raise exception 'Despesa não encontrada.' using errcode = 'P0001';
  end if;
  v_erro := app.validar_despesa_diaria(v_agencia, v_diaria, p_categoria, p_valor,
              p_comprovante, p_painel_antes, p_painel_depois, p_foto_adicional, p_latitude, p_longitude);
  if v_erro is not null then
    raise exception '%', v_erro using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_descricao, ''))) not between 2 and 200 then
    raise exception 'Descreva a despesa (de 2 a 200 letras).' using errcode = '22023';
  end if;
  update public.diaria_despesas
     set categoria = p_categoria, descricao = btrim(p_descricao), valor = p_valor,
         comprovante_caminho = p_comprovante, painel_antes_caminho = p_painel_antes,
         painel_depois_caminho = p_painel_depois, foto_adicional_caminho = p_foto_adicional,
         gps_latitude = p_latitude, gps_longitude = p_longitude
   where id = p_id;
end;
$$;
revoke execute on function public.editar_despesa_diaria(uuid, text, text, numeric, text, text, text, text, numeric, numeric)
  from public, anon;
grant execute on function public.editar_despesa_diaria(uuid, text, text, numeric, text, text, text, text, numeric, numeric)
  to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Storage: pasta diarias/<cliente>/<diaria>/ do bucket privado "arquivos".
-- Lê quem atende o cliente E vê contratos; envia quem atende o cliente E tria pedidos.
-- ---------------------------------------------------------------------------------------------
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and (
          (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'diarias')
          or ((storage.foldername(name))[2] in ('clientes', 'pecas', 'pedidos')
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
          or ((storage.foldername(name))[2] = 'diarias'
              and (select app.posso('contratos.ver'))
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
        ))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
      or ((storage.foldername(name))[2] = 'pecas'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c)
          and exists (select 1 from public.versoes v where v.caminho = name))
    )
  );

drop policy arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (select app.sou_equipe())
    and (
      (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'diarias')
      or ((storage.foldername(name))[2] = 'clientes'
          and (select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] in ('pecas', 'pedidos')
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] = 'diarias'
          and (select app.posso('pedidos.triar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );
