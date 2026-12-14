-- Serviços da proposta puxados do catálogo, com serviço novo sugerido na hora.
--
-- * O catálogo (servicos) ganha descrição, "o que inclui" e valor padrão: é o que preenche o item da
--   proposta ao escolher o serviço.
-- * Quem tem "propostas.editar" mas não edita configurações (o comercial) não cria serviço no
--   catálogo: sugere um serviço novo (servicos_sugeridos, "pendente"). Quem edita configurações
--   (gestor e dono) cria o serviço direto.
-- * Gestor ou dono confirma (vira serviço do catálogo e os itens que o usavam passam a apontar para
--   ele) ou recusa (o item continua na proposta como texto livre). Proposta com serviço pendente
--   não pode ser aprovada: o contrato só nasce com serviço do catálogo.

alter table public.servicos
  add column descricao text check (descricao is null or char_length(descricao) <= 2000),
  add column inclui text[] not null default '{}'::text[] check (cardinality(inclui) <= 30),
  add column valor_padrao numeric(12, 2) check (valor_padrao is null or valor_padrao >= 0),
  add column periodicidade_padrao text not null default 'mensal'
    check (periodicidade_padrao in ('mensal', 'vigencia', 'avulso'));
grant insert (descricao, inclui, valor_padrao, periodicidade_padrao) on public.servicos to authenticated;
grant update (descricao, inclui, valor_padrao, periodicidade_padrao) on public.servicos to authenticated;

create table public.servicos_sugeridos (
  id                    uuid primary key default gen_random_uuid(),
  agencia_id            uuid not null references public.agencias (id) on delete cascade,
  nome                  text not null check (char_length(btrim(nome)) between 2 and 80),
  medida                text not null default 'peca' check (medida in ('peca', 'hora', 'diaria')),
  descricao             text check (descricao is null or char_length(descricao) <= 2000),
  inclui                text[] not null default '{}'::text[] check (cardinality(inclui) <= 30),
  valor_padrao          numeric(12, 2) check (valor_padrao is null or valor_padrao >= 0),
  periodicidade_padrao  text not null default 'mensal'
                        check (periodicidade_padrao in ('mensal', 'vigencia', 'avulso')),
  situacao              text not null default 'pendente' check (situacao in ('pendente', 'confirmado', 'recusado')),
  servico_id            uuid,
  decidido_por          uuid,
  decidido_em           timestamptz,
  motivo_recusa         text check (motivo_recusa is null or char_length(motivo_recusa) <= 300),
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  criado_por            uuid default auth.uid(),
  excluido_em           timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, servico_id) references public.servicos (agencia_id, id)
);
create trigger servicos_sugeridos_atualizado_em before update on public.servicos_sugeridos
  for each row execute function app.tocar_atualizado_em();
alter table public.servicos_sugeridos enable row level security;
revoke all on public.servicos_sugeridos from anon, authenticated;
grant select on public.servicos_sugeridos to authenticated;
create policy servicos_sugeridos_ver on public.servicos_sugeridos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and ((select app.posso('propostas.editar')) or (select app.posso('configuracoes.editar')))
  );

alter table public.proposta_itens
  add column sugestao_id uuid,
  add foreign key (agencia_id, sugestao_id) references public.servicos_sugeridos (agencia_id, id);
alter table public.proposta_itens drop constraint proposta_item_formato_ou_servico;
alter table public.proposta_itens add constraint proposta_item_formato_ou_servico
  check (num_nonnulls(formato_id, servico_id, sugestao_id) <= 1);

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
    select coalesce(array_agg(left(btrim(x), 200)) filter (where btrim(x) <> ''), '{}'::text[])
      into v_inclui
    from jsonb_array_elements_text(coalesce(v_item -> 'inclui', '[]'::jsonb)) x;
    insert into public.proposta_itens (agencia_id, proposta_id, ordem, titulo, descricao, inclui, etapa,
      prazo, incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario)
    values (p_agencia, p_proposta, v_ordem, v_titulo,
      nullif(btrim(coalesce(v_item ->> 'descricao', '')), ''), v_inclui,
      nullif(btrim(coalesce(v_item ->> 'etapa', '')), ''),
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
    incluido, formato_id, servico_id, sugestao_id, quantidade, periodicidade, valor_unitario)
  select i.agencia_id, v_novo, i.ordem, i.titulo, i.descricao, i.inclui, i.etapa, i.prazo, i.incluido, i.formato_id,
    i.servico_id, case when g.situacao = 'pendente' then i.sugestao_id end, i.quantidade, i.periodicidade, i.valor_unitario
  from public.proposta_itens i
  left join public.servicos_sugeridos g on g.agencia_id = i.agencia_id and g.id = i.sugestao_id
  where i.proposta_id = p_id and i.agencia_id = v_agencia and i.excluido_em is null;
  return v_novo;
end;
$$;
revoke execute on function public.duplicar_proposta(uuid, text) from public, anon;
grant execute on function public.duplicar_proposta(uuid, text) to authenticated;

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
  if exists (
    select 1 from public.proposta_itens i
    join public.servicos_sugeridos g on g.agencia_id = i.agencia_id and g.id = i.sugestao_id
    where i.proposta_id = p_id and i.agencia_id = v_agencia and i.excluido_em is null and i.incluido
      and g.situacao = 'pendente'
  ) then
    raise exception 'Há serviço novo esperando confirmação do gestor ou do dono. Confirme o serviço antes de aprovar a proposta.' using errcode = 'P0001';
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

-- Sugerir serviço novo. Quem edita configurações cria o serviço direto no catálogo; os demais
-- (o comercial) deixam pendente para o gestor ou o dono confirmar.
create or replace function public.sugerir_servico(
  p_nome text, p_medida text, p_descricao text, p_inclui text[], p_valor numeric, p_periodicidade text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_nome    text := btrim(coalesce(p_nome, ''));
  v_desc    text := nullif(btrim(coalesce(p_descricao, '')), '');
  v_inclui  text[];
  v_id      uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para cadastrar serviço.' using errcode = '42501';
  end if;
  if char_length(v_nome) not between 2 and 80 then
    raise exception 'Dê um nome ao serviço (de 2 a 80 letras).' using errcode = '22023';
  end if;
  if coalesce(p_medida, 'peca') not in ('peca', 'hora', 'diaria') then
    raise exception 'Medida inválida.' using errcode = '22023';
  end if;
  if coalesce(p_periodicidade, 'mensal') not in ('mensal', 'vigencia', 'avulso') then
    raise exception 'Cobrança inválida.' using errcode = '22023';
  end if;
  if p_valor is not null and p_valor < 0 then
    raise exception 'O valor não pode ser negativo.' using errcode = '22023';
  end if;
  select coalesce(array_agg(left(btrim(x), 200)) filter (where btrim(x) <> ''), '{}'::text[])
    into v_inclui from unnest(coalesce(p_inclui, '{}'::text[])) x;
  if cardinality(v_inclui) > 30 then
    raise exception 'O serviço aceita até 30 itens em "o que inclui".' using errcode = '22023';
  end if;
  if exists (select 1 from public.servicos s
             where s.agencia_id = v_agencia and lower(s.nome) = lower(v_nome) and s.excluido_em is null) then
    raise exception 'Já existe um serviço com esse nome no catálogo. Escolha ele na lista.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.servicos_sugeridos g
             where g.agencia_id = v_agencia and lower(g.nome) = lower(v_nome) and g.situacao = 'pendente'
               and g.excluido_em is null) then
    raise exception 'Esse serviço já foi sugerido e espera confirmação.' using errcode = 'P0001';
  end if;

  if app.posso('configuracoes.editar') then
    insert into public.servicos (agencia_id, nome, medida, descricao, inclui, valor_padrao, periodicidade_padrao)
    values (v_agencia, v_nome, coalesce(p_medida, 'peca'), v_desc, v_inclui, p_valor,
            coalesce(p_periodicidade, 'mensal'))
    returning id into v_id;
    return jsonb_build_object('tipo', 'servico', 'id', v_id);
  end if;
  insert into public.servicos_sugeridos (agencia_id, nome, medida, descricao, inclui, valor_padrao,
    periodicidade_padrao)
  values (v_agencia, v_nome, coalesce(p_medida, 'peca'), v_desc, v_inclui, p_valor,
          coalesce(p_periodicidade, 'mensal'))
  returning id into v_id;
  return jsonb_build_object('tipo', 'sugestao', 'id', v_id);
end;
$$;

-- Gestor ou dono decide a sugestão. Confirmar cria o serviço no catálogo e religa os itens.
create or replace function public.decidir_servico_sugerido(p_id uuid, p_decisao text, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_g       public.servicos_sugeridos;
  v_servico uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('configuracoes.editar') then
    raise exception 'Só o gestor ou o dono decide serviço novo.' using errcode = '42501';
  end if;
  if p_decisao not in ('confirmado', 'recusado') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  select * into v_g from public.servicos_sugeridos
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Sugestão não encontrada.' using errcode = 'P0001';
  end if;
  if v_g.situacao <> 'pendente' then
    raise exception 'Esta sugestão já foi decidida.' using errcode = 'P0001';
  end if;

  if p_decisao = 'confirmado' then
    select s.id into v_servico from public.servicos s
      where s.agencia_id = v_agencia and lower(s.nome) = lower(v_g.nome) and s.excluido_em is null;
    if v_servico is null then
      insert into public.servicos (agencia_id, nome, medida, descricao, inclui, valor_padrao, periodicidade_padrao)
      values (v_agencia, v_g.nome, v_g.medida, v_g.descricao, v_g.inclui, v_g.valor_padrao,
              v_g.periodicidade_padrao)
      returning id into v_servico;
    end if;
    update public.proposta_itens set servico_id = v_servico, sugestao_id = null
     where agencia_id = v_agencia and sugestao_id = p_id and excluido_em is null;
    update public.servicos_sugeridos
       set situacao = 'confirmado', servico_id = v_servico, decidido_por = auth.uid(), decidido_em = now()
     where id = p_id;
    return v_servico;
  end if;

  update public.proposta_itens set sugestao_id = null
   where agencia_id = v_agencia and sugestao_id = p_id and excluido_em is null;
  update public.servicos_sugeridos
     set situacao = 'recusado', decidido_por = auth.uid(), decidido_em = now(),
         motivo_recusa = left(nullif(btrim(coalesce(p_motivo, '')), ''), 300)
   where id = p_id;
  return null;
end;
$$;

revoke execute on function public.sugerir_servico(text, text, text, text[], numeric, text) from public, anon;
grant execute on function public.sugerir_servico(text, text, text, text[], numeric, text) to authenticated;
revoke execute on function public.decidir_servico_sugerido(uuid, text, text) from public, anon;
grant execute on function public.decidir_servico_sugerido(uuid, text, text) to authenticated;
