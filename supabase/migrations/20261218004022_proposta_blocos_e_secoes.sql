-- Propostas mais ricas, no modelo do link da Base44:
--
-- * Cada serviço ganha um "grupo" (tipo de serviço: Marketing, Branding, Audiovisual...) e "seções":
--   uma lista de {titulo, texto} que o cliente abre uma a uma.
-- * A proposta escolhe como agrupar os serviços no link: por etapa, por grupo ou sem agrupar.
-- * A proposta ganha "blocos" antes dos serviços (leitura do desafio, diagnóstico, nossa proposta):
--   cada bloco tem título, texto e até 6 imagens (prints, fotos) guardadas no bucket "arquivos",
--   na pasta <agência>/propostas/.
-- O link público segue só leitura; as imagens saem por uma rota que confere a proposta.

alter table public.propostas
  add column agrupar_por text not null default 'etapa'
    check (agrupar_por in ('etapa', 'grupo', 'nenhum')),
  add column blocos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(blocos) = 'array' and char_length(blocos::text) <= 80000);

alter table public.proposta_itens
  add column grupo text check (grupo is null or char_length(grupo) <= 60),
  add column secoes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(secoes) = 'array' and jsonb_array_length(secoes) <= 30
           and char_length(secoes::text) <= 40000);

-- Limpa e confere os blocos: tipo, título, texto e imagens (o caminho tem de ser da própria agência).
create or replace function app.normalizar_blocos(p_agencia uuid, p_blocos jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_b      jsonb;
  v_img    jsonb;
  v_saida  jsonb := '[]'::jsonb;
  v_imgs   jsonb;
  v_tipo   text;
  v_titulo text;
  v_corpo  text;
  v_cam    text;
begin
  if p_blocos is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_blocos) <> 'array' or jsonb_array_length(p_blocos) > 20 then
    raise exception 'Blocos inválidos (até 20).' using errcode = '22023';
  end if;
  for v_b in select * from jsonb_array_elements(p_blocos) loop
    v_tipo := coalesce(nullif(v_b ->> 'tipo', ''), 'texto');
    v_titulo := btrim(coalesce(v_b ->> 'titulo', ''));
    v_corpo := btrim(coalesce(v_b ->> 'corpo', ''));
    if v_tipo not in ('texto', 'diagnostico', 'destaque') then
      raise exception 'Tipo de bloco inválido.' using errcode = '22023';
    end if;
    if char_length(v_titulo) > 160 then
      raise exception 'Título de bloco longo demais (até 160 letras).' using errcode = '22023';
    end if;
    if char_length(v_corpo) > 8000 then
      raise exception 'Texto de bloco longo demais (até 8.000 letras).' using errcode = '22023';
    end if;
    v_imgs := '[]'::jsonb;
    if jsonb_typeof(coalesce(v_b -> 'imagens', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(v_b -> 'imagens', '[]'::jsonb)) > 6 then
      raise exception 'Cada bloco aceita até 6 imagens.' using errcode = '22023';
    end if;
    for v_img in select * from jsonb_array_elements(coalesce(v_b -> 'imagens', '[]'::jsonb)) loop
      v_cam := coalesce(v_img ->> 'caminho', '');
      if left(v_cam, char_length(p_agencia::text) + 11) <> p_agencia::text || '/propostas/'
         or v_cam like '%..%' or char_length(v_cam) > 300 then
        raise exception 'Imagem inválida. Envie de novo.' using errcode = '22023';
      end if;
      if char_length(coalesce(v_img ->> 'legenda', '')) > 200 then
        raise exception 'Legenda de imagem longa demais (até 200 letras).' using errcode = '22023';
      end if;
      v_imgs := v_imgs || jsonb_build_array(jsonb_build_object(
        'caminho', v_cam, 'legenda', btrim(coalesce(v_img ->> 'legenda', ''))));
    end loop;
    if v_titulo <> '' or v_corpo <> '' or jsonb_array_length(v_imgs) > 0 then
      v_saida := v_saida || jsonb_build_array(jsonb_build_object(
        'tipo', v_tipo, 'titulo', v_titulo, 'corpo', v_corpo, 'imagens', v_imgs));
    end if;
  end loop;
  return v_saida;
end;
$$;
revoke execute on function app.normalizar_blocos(uuid, jsonb) from public, anon, authenticated;

-- Limpa e confere as seções de um serviço: título (até 160) e texto (até 4.000), no máximo 30.
create or replace function app.normalizar_secoes(p_secoes jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_s     jsonb;
  v_saida jsonb := '[]'::jsonb;
  v_titulo text;
  v_texto  text;
begin
  if p_secoes is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_secoes) <> 'array' or jsonb_array_length(p_secoes) > 30 then
    raise exception 'Cada serviço aceita até 30 seções.' using errcode = '22023';
  end if;
  for v_s in select * from jsonb_array_elements(p_secoes) loop
    v_titulo := btrim(coalesce(v_s ->> 'titulo', ''));
    v_texto := btrim(coalesce(v_s ->> 'texto', ''));
    if char_length(v_titulo) > 160 then
      raise exception 'Título de seção longo demais (até 160 letras).' using errcode = '22023';
    end if;
    if char_length(v_texto) > 4000 then
      raise exception 'Texto de seção longo demais (até 4.000 letras).' using errcode = '22023';
    end if;
    if v_titulo <> '' then
      v_saida := v_saida || jsonb_build_array(jsonb_build_object('titulo', v_titulo, 'texto', v_texto));
    end if;
  end loop;
  return v_saida;
end;
$$;
revoke execute on function app.normalizar_secoes(jsonb) from public, anon, authenticated;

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
    if nullif(v_item ->> 'sugestao_id', '') is not null and not exists (
      select 1 from public.servicos_sugeridos g
      where g.agencia_id = p_agencia and g.id = (v_item ->> 'sugestao_id')::uuid
        and g.situacao = 'pendente' and g.excluido_em is null
    ) then
      raise exception 'O serviço sugerido não está mais pendente. Escolha outro do catálogo.' using errcode = 'P0001';
    end if;
    select coalesce(array_agg(left(btrim(x), 600)) filter (where btrim(x) <> ''), '{}'::text[])
      into v_inclui
    from jsonb_array_elements_text(coalesce(v_item -> 'inclui', '[]'::jsonb)) x;
    insert into public.proposta_itens (agencia_id, proposta_id, ordem, titulo, descricao, inclui, etapa, grupo,
      secoes, prazo, incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario)
    values (p_agencia, p_proposta, v_ordem, v_titulo,
      nullif(btrim(coalesce(v_item ->> 'descricao', '')), ''), v_inclui,
      nullif(btrim(coalesce(v_item ->> 'etapa', '')), ''),
      nullif(btrim(coalesce(v_item ->> 'grupo', '')), ''),
      app.normalizar_secoes(v_item -> 'secoes'),
      nullif(btrim(coalesce(v_item ->> 'prazo', '')), ''),
      coalesce((v_item ->> 'incluido')::boolean, true),
      nullif(v_item ->> 'formato_id', '')::uuid, nullif(v_item ->> 'servico_id', '')::uuid,
      nullif(v_item ->> 'sugestao_id', '')::uuid,
      coalesce(nullif(v_item ->> 'quantidade', '')::integer, 1),
      coalesce(nullif(v_item ->> 'periodicidade', ''), 'mensal'),
      coalesce(nullif(v_item ->> 'valor_unitario', '')::numeric, 0));
    v_ordem := v_ordem + 1;
  end loop;
end;
$$;
revoke execute on function app.gravar_itens_proposta(uuid, uuid, jsonb) from public, anon, authenticated;

-- salvar_proposta: dois parâmetros novos (agrupamento e blocos), opcionais.
drop function public.salvar_proposta(uuid, uuid, text, text, text, text, text, text, text, date, jsonb, jsonb);

create or replace function public.salvar_proposta(
  p_id uuid, p_cliente uuid, p_prospecto text, p_contato_nome text, p_contato_email text,
  p_contato_telefone text, p_titulo text, p_introducao text, p_condicoes text, p_validade date,
  p_pagamento jsonb, p_itens jsonb,
  p_agrupar text default null, p_blocos jsonb default null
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
  v_agrupar text := coalesce(p_agrupar, 'etapa');
  v_blocos  jsonb;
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
  if v_agrupar not in ('etapa', 'grupo', 'nenhum') then
    raise exception 'Agrupamento inválido.' using errcode = '22023';
  end if;
  v_blocos := app.normalizar_blocos(v_agencia, p_blocos);

  if v_id is null then
    select c.nome into v_nome from public.clientes c where c.agencia_id = v_agencia and c.id = p_cliente;
    insert into public.propostas (agencia_id, slug, cliente_id, prospecto_nome, contato_nome, contato_email,
      contato_telefone, titulo, introducao, condicoes, pagamento, validade_ate, agrupar_por, blocos)
    values (v_agencia, app.slug_da_proposta(coalesce(v_nome, v_prosp)), p_cliente,
      case when p_cliente is null then v_prosp end,
      nullif(btrim(coalesce(p_contato_nome, '')), ''), nullif(btrim(coalesce(p_contato_email, '')), ''),
      nullif(btrim(coalesce(p_contato_telefone, '')), ''), btrim(p_titulo),
      nullif(btrim(coalesce(p_introducao, '')), ''), nullif(btrim(coalesce(p_condicoes, '')), ''),
      coalesce(p_pagamento, '{}'::jsonb), p_validade, v_agrupar, v_blocos)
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
           validade_ate = p_validade,
           agrupar_por = v_agrupar,
           blocos = case when p_blocos is null then blocos else v_blocos end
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
revoke execute on function public.salvar_proposta(uuid, uuid, text, text, text, text, text, text, text, date, jsonb, jsonb, text, jsonb)
  from public, anon;
grant execute on function public.salvar_proposta(uuid, uuid, text, text, text, text, text, text, text, date, jsonb, jsonb, text, jsonb)
  to authenticated;

-- Cópia leva também o agrupamento, os blocos, os grupos e as seções.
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
  insert into public.propostas (agencia_id, slug, prospecto_nome, titulo, introducao, condicoes, pagamento,
    validade_ate, agrupar_por, blocos)
  values (v_agencia, app.slug_da_proposta(v_nome), v_nome, v_p.titulo, v_p.introducao, v_p.condicoes,
    v_p.pagamento, null, v_p.agrupar_por, v_p.blocos)
  returning id into v_novo;
  insert into public.proposta_itens (agencia_id, proposta_id, ordem, titulo, descricao, inclui, etapa, grupo,
    secoes, prazo, incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario)
  select i.agencia_id, v_novo, i.ordem, i.titulo, i.descricao, i.inclui, i.etapa, i.grupo, i.secoes, i.prazo,
    i.incluido, i.formato_id, i.servico_id, case when g.situacao = 'pendente' then i.sugestao_id end,
    i.quantidade, i.periodicidade, i.valor_unitario
  from public.proposta_itens i
  left join public.servicos_sugeridos g on g.agencia_id = i.agencia_id and g.id = i.sugestao_id
  where i.proposta_id = p_id and i.agencia_id = v_agencia and i.excluido_em is null;
  return v_novo;
end;
$$;
revoke execute on function public.duplicar_proposta(uuid, text) from public, anon;
grant execute on function public.duplicar_proposta(uuid, text) to authenticated;

-- Link público: agora com agrupamento, blocos, grupo e seções de cada serviço.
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
    'agrupar_por', v_p.agrupar_por,
    'blocos', v_p.blocos,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'titulo', i.titulo, 'descricao', i.descricao, 'inclui', to_jsonb(i.inclui), 'etapa', i.etapa,
        'grupo', i.grupo, 'secoes', i.secoes,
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
