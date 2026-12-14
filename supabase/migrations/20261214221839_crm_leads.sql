-- CRM de prospecção e leads: funil do comercial, antes da proposta.
--
-- Etapas: prospecção, qualificação, reunião de diagnóstico, proposta, ganho ou perdido.
-- A proposta nasce do lead (propostas.lead_id); quando é enviada o lead vai para "proposta", e
-- quando é aprovada o lead vira "ganho" e passa a apontar para o cliente criado. Lead ganho
-- sem proposta também vira cliente. Acesso: equipe com "propostas.editar" (o comercial).

create table public.leads (
  id                 uuid primary key default gen_random_uuid(),
  agencia_id         uuid not null references public.agencias (id) on delete cascade,
  empresa            text not null check (char_length(btrim(empresa)) between 2 and 120),
  contato_nome       text check (contato_nome is null or char_length(contato_nome) <= 120),
  contato_email      text check (contato_email is null or char_length(contato_email) <= 160),
  contato_telefone   text check (contato_telefone is null or char_length(contato_telefone) <= 30),
  origem             text not null default 'outro'
                     check (origem in ('indicacao', 'site', 'instagram', 'linkedin', 'evento', 'trafego',
                                       'prospeccao_ativa', 'cliente', 'outro')),
  responsavel_id     uuid,
  etapa              text not null default 'prospeccao'
                     check (etapa in ('prospeccao', 'qualificacao', 'reuniao', 'proposta', 'ganho', 'perdido')),
  motivo_perda       text check (motivo_perda is null or char_length(motivo_perda) <= 300),
  valor_estimado     numeric(12, 2) check (valor_estimado is null or valor_estimado >= 0),
  proxima_acao       text check (proxima_acao is null or char_length(proxima_acao) <= 200),
  proxima_acao_em    date,
  observacoes        text check (observacoes is null or char_length(observacoes) <= 2000),
  cliente_id         uuid,
  etapa_em           timestamptz not null default now(),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  criado_por         uuid default auth.uid(),
  excluido_em        timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, responsavel_id) references public.membros (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  constraint lead_perdido_com_motivo check (etapa <> 'perdido' or motivo_perda is not null)
);
create index leads_agencia_etapa on public.leads (agencia_id, etapa) where excluido_em is null;
create trigger leads_atualizado_em before update on public.leads
  for each row execute function app.tocar_atualizado_em();

create table public.lead_contatos (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  lead_id        uuid not null,
  tipo           text not null default 'outro'
                 check (tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'outro')),
  resumo         text not null check (char_length(btrim(resumo)) between 2 and 1000),
  feito_em       timestamptz not null default now(),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, lead_id) references public.leads (agencia_id, id)
);
create index lead_contatos_lead on public.lead_contatos (agencia_id, lead_id, feito_em desc);
create trigger lead_contatos_atualizado_em before update on public.lead_contatos
  for each row execute function app.tocar_atualizado_em();

alter table public.propostas
  add column lead_id uuid,
  add foreign key (agencia_id, lead_id) references public.leads (agencia_id, id);

alter table public.leads enable row level security;
alter table public.lead_contatos enable row level security;
revoke all on public.leads, public.lead_contatos from anon, authenticated;
grant select on public.leads, public.lead_contatos to authenticated;
create policy leads_ver on public.leads for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (select app.posso('propostas.editar')));
create policy lead_contatos_ver on public.lead_contatos for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (select app.posso('propostas.editar')));

create or replace function app.acesso_comercial()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('propostas.editar') then
    raise exception 'Sem permissão para o comercial.' using errcode = '42501';
  end if;
  return v_agencia;
end;
$$;
revoke execute on function app.acesso_comercial() from public, anon, authenticated;

create or replace function public.salvar_lead(
  p_id uuid, p_empresa text, p_contato_nome text, p_contato_email text, p_contato_telefone text,
  p_origem text, p_responsavel uuid, p_valor numeric, p_proxima_acao text, p_proxima_acao_em date,
  p_observacoes text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
  v_id      uuid := p_id;
  v_resp    uuid := p_responsavel;
  v_empresa text := btrim(coalesce(p_empresa, ''));
begin
  if char_length(v_empresa) not between 2 and 120 then
    raise exception 'Informe o nome da empresa (de 2 a 120 letras).' using errcode = '22023';
  end if;
  if coalesce(p_origem, 'outro') not in ('indicacao', 'site', 'instagram', 'linkedin', 'evento', 'trafego',
                                         'prospeccao_ativa', 'cliente', 'outro') then
    raise exception 'Origem inválida.' using errcode = '22023';
  end if;
  if p_valor is not null and p_valor < 0 then
    raise exception 'O valor estimado não pode ser negativo.' using errcode = '22023';
  end if;
  if v_resp is null then
    select m.id into v_resp from public.membros m
     where m.agencia_id = v_agencia and m.pessoa_id = auth.uid() and m.ativo and m.excluido_em is null;
  elsif not exists (select 1 from public.membros m
                    where m.agencia_id = v_agencia and m.id = v_resp and m.ativo and m.excluido_em is null) then
    raise exception 'Responsável não encontrado.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.leads (agencia_id, empresa, contato_nome, contato_email, contato_telefone, origem,
      responsavel_id, valor_estimado, proxima_acao, proxima_acao_em, observacoes)
    values (v_agencia, v_empresa, nullif(btrim(coalesce(p_contato_nome, '')), ''),
      nullif(btrim(coalesce(p_contato_email, '')), ''), nullif(btrim(coalesce(p_contato_telefone, '')), ''),
      coalesce(p_origem, 'outro'), v_resp, p_valor, nullif(btrim(coalesce(p_proxima_acao, '')), ''),
      p_proxima_acao_em, nullif(btrim(coalesce(p_observacoes, '')), ''))
    returning id into v_id;
  else
    update public.leads
       set empresa = v_empresa, contato_nome = nullif(btrim(coalesce(p_contato_nome, '')), ''),
           contato_email = nullif(btrim(coalesce(p_contato_email, '')), ''),
           contato_telefone = nullif(btrim(coalesce(p_contato_telefone, '')), ''),
           origem = coalesce(p_origem, 'outro'), responsavel_id = v_resp, valor_estimado = p_valor,
           proxima_acao = nullif(btrim(coalesce(p_proxima_acao, '')), ''), proxima_acao_em = p_proxima_acao_em,
           observacoes = nullif(btrim(coalesce(p_observacoes, '')), '')
     where id = v_id and agencia_id = v_agencia and excluido_em is null;
    if not found then
      raise exception 'Lead não encontrado.' using errcode = 'P0001';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.mudar_etapa_lead(p_id uuid, p_etapa text, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
  v_l       public.leads;
  v_motivo  text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_cliente uuid;
begin
  if p_etapa not in ('prospeccao', 'qualificacao', 'reuniao', 'proposta', 'ganho', 'perdido') then
    raise exception 'Etapa inválida.' using errcode = '22023';
  end if;
  select * into v_l from public.leads
    where id = p_id and agencia_id = v_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Lead não encontrado.' using errcode = 'P0001';
  end if;
  if v_l.etapa = 'ganho' then
    raise exception 'Lead ganho já virou cliente e não muda de etapa.' using errcode = 'P0001';
  end if;
  if p_etapa = 'perdido' and (v_motivo is null or char_length(v_motivo) < 3) then
    raise exception 'Diga o motivo da perda: é o que mais ensina sobre a oferta.' using errcode = '22023';
  end if;

  if p_etapa = 'ganho' then
    insert into public.clientes (agencia_id, nome, status) values (v_agencia, v_l.empresa, 'ativo')
    returning id into v_cliente;
    if v_l.contato_nome is not null then
      insert into public.contatos (agencia_id, cliente_id, nome, email, telefone)
      values (v_agencia, v_cliente, v_l.contato_nome, v_l.contato_email, v_l.contato_telefone);
    end if;
  end if;
  update public.leads
     set etapa = p_etapa, etapa_em = now(),
         motivo_perda = case when p_etapa = 'perdido' then v_motivo end,
         cliente_id = coalesce(v_cliente, cliente_id)
   where id = p_id;
end;
$$;

create or replace function public.registrar_contato_lead(
  p_lead uuid, p_tipo text, p_resumo text, p_proxima_acao text, p_proxima_acao_em date
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
  v_id      uuid;
begin
  if not exists (select 1 from public.leads where id = p_lead and agencia_id = v_agencia and excluido_em is null) then
    raise exception 'Lead não encontrado.' using errcode = 'P0001';
  end if;
  insert into public.lead_contatos (agencia_id, lead_id, tipo, resumo)
  values (v_agencia, p_lead, coalesce(p_tipo, 'outro'), btrim(coalesce(p_resumo, '')))
  returning id into v_id;
  -- a próxima ação sempre acompanha o último contato (vazia = nenhuma combinada)
  update public.leads
     set proxima_acao = nullif(btrim(coalesce(p_proxima_acao, '')), ''),
         proxima_acao_em = case when nullif(btrim(coalesce(p_proxima_acao, '')), '') is null then null
                                else p_proxima_acao_em end
   where id = p_lead;
  return v_id;
end;
$$;

create or replace function public.excluir_lead(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
begin
  if exists (select 1 from public.leads where id = p_id and agencia_id = v_agencia and etapa = 'ganho') then
    raise exception 'Lead ganho virou cliente e não pode ser excluído.' using errcode = 'P0001';
  end if;
  update public.leads set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null;
  if not found then
    raise exception 'Lead não encontrado.' using errcode = 'P0001';
  end if;
end;
$$;

-- A proposta nasce do lead: guarda o vínculo e leva o lead para "proposta".
create or replace function public.ligar_proposta_ao_lead(p_proposta uuid, p_lead uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
begin
  if not exists (select 1 from public.leads where id = p_lead and agencia_id = v_agencia and excluido_em is null
                 and etapa not in ('ganho', 'perdido')) then
    raise exception 'Lead não encontrado ou já encerrado.' using errcode = 'P0001';
  end if;
  update public.propostas set lead_id = p_lead
   where id = p_proposta and agencia_id = v_agencia and excluido_em is null
     and status not in ('aprovada', 'recusada');
  if not found then
    raise exception 'Proposta não encontrada ou já decidida.' using errcode = 'P0001';
  end if;
  update public.leads set etapa = 'proposta', etapa_em = now()
   where id = p_lead and etapa in ('prospeccao', 'qualificacao', 'reuniao');
end;
$$;

-- Aprovada: o lead vira ganho e aponta para o cliente. Enviada: o lead vai para "proposta".
create or replace function app.lead_acompanha_proposta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.lead_id is null or new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'aprovada' then
    update public.leads set etapa = 'ganho', etapa_em = now(), motivo_perda = null,
           cliente_id = new.cliente_id
     where id = new.lead_id and agencia_id = new.agencia_id and etapa <> 'ganho';
  elsif new.status in ('aguardando', 'enviada') then
    update public.leads set etapa = 'proposta', etapa_em = now()
     where id = new.lead_id and agencia_id = new.agencia_id
       and etapa in ('prospeccao', 'qualificacao', 'reuniao');
  end if;
  return new;
end;
$$;
create trigger propostas_atualiza_lead after update of status on public.propostas
  for each row execute function app.lead_acompanha_proposta();

revoke execute on function public.salvar_lead(uuid, text, text, text, text, text, uuid, numeric, text, date, text) from public, anon;
grant execute on function public.salvar_lead(uuid, text, text, text, text, text, uuid, numeric, text, date, text) to authenticated;
revoke execute on function public.mudar_etapa_lead(uuid, text, text) from public, anon;
grant execute on function public.mudar_etapa_lead(uuid, text, text) to authenticated;
revoke execute on function public.registrar_contato_lead(uuid, text, text, text, date) from public, anon;
grant execute on function public.registrar_contato_lead(uuid, text, text, text, date) to authenticated;
revoke execute on function public.excluir_lead(uuid) from public, anon;
grant execute on function public.excluir_lead(uuid) to authenticated;
revoke execute on function public.ligar_proposta_ao_lead(uuid, uuid) from public, anon;
grant execute on function public.ligar_proposta_ao_lead(uuid, uuid) to authenticated;
