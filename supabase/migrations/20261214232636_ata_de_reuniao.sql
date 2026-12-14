-- Ata de reunião: anotações e decisões na própria reunião, guardadas na ficha do cliente, e
-- pendências sugeridas com responsável e prazo. O responsável aprova (ou recusa) a sua pendência;
-- só então ela vira tarefa dele, que ele conclui.

alter table public.reunioes
  add column ata text check (ata is null or char_length(ata) <= 20000),
  add column decisoes text check (decisoes is null or char_length(decisoes) <= 8000),
  add column ata_em timestamptz,
  add column ata_por uuid;

create table public.reuniao_pendencias (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias (id) on delete cascade,
  reuniao_id      uuid not null,
  descricao       text not null check (char_length(btrim(descricao)) between 2 and 500),
  responsavel_id  uuid not null,
  prazo           date,
  situacao        text not null default 'sugerida' check (situacao in ('sugerida', 'aceita', 'recusada', 'concluida')),
  motivo_recusa   text check (motivo_recusa is null or char_length(motivo_recusa) <= 300),
  decidido_em     timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid(),
  excluido_em     timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, reuniao_id) references public.reunioes (agencia_id, id),
  foreign key (agencia_id, responsavel_id) references public.membros (agencia_id, id)
);
create index reuniao_pendencias_reuniao on public.reuniao_pendencias (reuniao_id) where excluido_em is null;
create trigger reuniao_pendencias_atualizado_em before update on public.reuniao_pendencias
  for each row execute function app.tocar_atualizado_em();

-- Sou o responsável desta pendência? (sem passar pelo RLS, para não haver ciclo)
create or replace function app.sou_responsavel_da_pendencia(p_pendencia uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.reuniao_pendencias rp
    join public.membros m on m.agencia_id = rp.agencia_id and m.id = rp.responsavel_id
    where rp.id = p_pendencia and rp.excluido_em is null and m.pessoa_id = auth.uid()
  );
$$;
create or replace function app.tenho_pendencia_na_reuniao(p_reuniao uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.reuniao_pendencias rp
    join public.membros m on m.agencia_id = rp.agencia_id and m.id = rp.responsavel_id
    where rp.reuniao_id = p_reuniao and rp.excluido_em is null and m.pessoa_id = auth.uid()
  );
$$;
revoke execute on function app.sou_responsavel_da_pendencia(uuid), app.tenho_pendencia_na_reuniao(uuid) from public, anon;
grant execute on function app.sou_responsavel_da_pendencia(uuid), app.tenho_pendencia_na_reuniao(uuid) to authenticated;

-- Quem tem pendência numa reunião passa a vê-la.
drop policy reunioes_ver on public.reunioes;
create policy reunioes_ver on public.reunioes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (
      criado_por = (select auth.uid())
      or (select app.participo_da_reuniao(id))
      or (select app.tenho_pendencia_na_reuniao(id))
      or (select app.posso('configuracoes.editar'))
      or (tipo = 'comercial' and (select app.posso('propostas.editar')))
      or (tipo = 'cliente' and cliente_id in (select app.clientes_da_equipe()))
    )
  );

alter table public.reuniao_pendencias enable row level security;
revoke all on public.reuniao_pendencias from anon, authenticated;
grant select on public.reuniao_pendencias to authenticated;
create policy reuniao_pendencias_ver on public.reuniao_pendencias for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null
    and exists (select 1 from public.reunioes r where r.agencia_id = reuniao_pendencias.agencia_id
                and r.id = reuniao_pendencias.reuniao_id)
  );

-- A ata aparece para quem vê a reunião: as colunas novas entram no select já concedido.

create or replace function app.pode_mexer_na_reuniao(p_reuniao uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.reunioes r
    where r.id = p_reuniao and r.agencia_id = app.agencia_ativa() and r.excluido_em is null
      and app.sou_equipe()
      and (r.criado_por = auth.uid() or app.participo_da_reuniao(r.id) or app.posso('configuracoes.editar')
           or (r.tipo = 'comercial' and app.posso('propostas.editar')))
  );
$$;
revoke execute on function app.pode_mexer_na_reuniao(uuid) from public, anon;
grant execute on function app.pode_mexer_na_reuniao(uuid) to authenticated;

-- Grava a ata e marca a reunião como realizada.
create or replace function public.salvar_ata(p_reuniao uuid, p_ata text, p_decisoes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not app.pode_mexer_na_reuniao(p_reuniao) then
    raise exception 'Reunião não encontrada ou sem permissão para registrar a ata.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_ata, '')) > 20000 or char_length(coalesce(p_decisoes, '')) > 8000 then
    raise exception 'Texto longo demais.' using errcode = '22023';
  end if;
  update public.reunioes
     set ata = nullif(btrim(coalesce(p_ata, '')), ''),
         decisoes = nullif(btrim(coalesce(p_decisoes, '')), ''),
         ata_em = now(), ata_por = auth.uid(),
         status = case when status = 'agendada' then 'realizada' else status end
   where id = p_reuniao and status <> 'cancelada';
  if not found then
    raise exception 'Reunião cancelada não recebe ata.' using errcode = 'P0001';
  end if;
end;
$$;

-- Sugere uma pendência a um responsável; ele é avisado.
create or replace function public.sugerir_pendencia(p_reuniao uuid, p_descricao text, p_responsavel uuid, p_prazo date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid;
  v_pessoa  uuid;
  v_titulo  text;
begin
  if auth.uid() is null or not app.pode_mexer_na_reuniao(p_reuniao) then
    raise exception 'Reunião não encontrada ou sem permissão.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_descricao, ''))) not between 2 and 500 then
    raise exception 'Descreva a pendência (de 2 a 500 letras).' using errcode = '22023';
  end if;
  select m.pessoa_id into v_pessoa from public.membros m
   where m.agencia_id = v_agencia and m.id = p_responsavel and m.ativo and m.excluido_em is null;
  if not found then
    raise exception 'Escolha um responsável da equipe.' using errcode = 'P0001';
  end if;
  insert into public.reuniao_pendencias (agencia_id, reuniao_id, descricao, responsavel_id, prazo)
  values (v_agencia, p_reuniao, btrim(p_descricao), p_responsavel, p_prazo)
  returning id into v_id;
  select r.titulo into v_titulo from public.reunioes r where r.id = p_reuniao;
  perform app.notificar(v_agencia, v_pessoa, 'reuniao', 'Pendência para você aprovar',
    btrim(p_descricao) || ' (reunião: ' || v_titulo || ')', null, null, null);
  return v_id;
end;
$$;

-- Tira uma sugestão que ainda não foi decidida.
create or replace function public.remover_pendencia(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reuniao_pendencias set excluido_em = now()
   where id = p_id and agencia_id = app.agencia_ativa() and excluido_em is null and situacao = 'sugerida'
     and app.pode_mexer_na_reuniao(reuniao_id);
  if not found then
    raise exception 'Pendência não encontrada, já decidida ou sem permissão.' using errcode = 'P0001';
  end if;
end;
$$;

-- O responsável aceita ou recusa; o autor da sugestão é avisado.
create or replace function public.decidir_pendencia(p_id uuid, p_decisao text, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.reuniao_pendencias;
begin
  if p_decisao not in ('aceita', 'recusada') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  if p_decisao = 'recusada' and char_length(btrim(coalesce(p_motivo, ''))) < 2 then
    raise exception 'Diga por que recusou.' using errcode = '22023';
  end if;
  select * into v_p from public.reuniao_pendencias
   where id = p_id and agencia_id = app.agencia_ativa() and excluido_em is null and situacao = 'sugerida'
     and app.sou_responsavel_da_pendencia(id);
  if not found then
    raise exception 'Só o responsável decide uma pendência ainda não decidida.' using errcode = 'P0001';
  end if;
  update public.reuniao_pendencias
     set situacao = p_decisao, decidido_em = now(),
         motivo_recusa = case when p_decisao = 'recusada' then left(btrim(p_motivo), 300) end
   where id = p_id;
  if v_p.criado_por is not null then
    perform app.notificar(v_p.agencia_id, v_p.criado_por, 'reuniao',
      case when p_decisao = 'aceita' then 'Pendência aceita' else 'Pendência recusada' end,
      v_p.descricao, null, null, null);
  end if;
end;
$$;

create or replace function public.concluir_pendencia(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reuniao_pendencias set situacao = 'concluida', decidido_em = now()
   where id = p_id and agencia_id = app.agencia_ativa() and excluido_em is null and situacao = 'aceita'
     and app.sou_responsavel_da_pendencia(id);
  if not found then
    raise exception 'Só o responsável conclui uma pendência aceita.' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.salvar_ata(uuid, text, text), public.sugerir_pendencia(uuid, text, uuid, date),
  public.remover_pendencia(uuid), public.decidir_pendencia(uuid, text, text), public.concluir_pendencia(uuid)
  from public, anon;
grant execute on function public.salvar_ata(uuid, text, text), public.sugerir_pendencia(uuid, text, uuid, date),
  public.remover_pendencia(uuid), public.decidir_pendencia(uuid, text, text), public.concluir_pendencia(uuid)
  to authenticated;
