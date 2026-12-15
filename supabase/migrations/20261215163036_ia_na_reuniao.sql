-- IA na reunião: um bot entra na chamada pelo link, grava a transcrição e, ao fim, o Flow gera a
-- ata, as decisões e as pendências sugeridas (que continuam esperando o aceite do responsável).
-- O usuário liga ou desliga a IA por reunião. Só o servidor (service_role) grava o resultado.

alter table public.reunioes
  add column ia_participa boolean not null default false,
  add column ia_situacao text not null default 'desligada'
    check (ia_situacao in ('desligada', 'agendada', 'gravando', 'processando', 'pronta', 'erro')),
  add column ia_bot_id text check (ia_bot_id is null or char_length(ia_bot_id) <= 100),
  add column ia_erro text check (ia_erro is null or char_length(ia_erro) <= 500);
create unique index reunioes_ia_bot on public.reunioes (ia_bot_id) where ia_bot_id is not null;

-- O usuário (que mexe na reunião) liga/desliga a IA e guarda o bot criado ou o erro ao criá-lo.
create or replace function public.definir_ia_reuniao(p_id uuid, p_participa boolean, p_bot text, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not app.pode_mexer_na_reuniao(p_id) then
    raise exception 'Reunião não encontrada ou sem permissão.' using errcode = 'P0001';
  end if;
  if p_participa and not exists (
    select 1 from public.reunioes where id = p_id and nullif(btrim(coalesce(link, '')), '') is not null
  ) then
    raise exception 'Informe o link da chamada para a IA poder entrar.' using errcode = '22023';
  end if;
  update public.reunioes
     set ia_participa = p_participa,
         ia_bot_id = case when p_participa then nullif(p_bot, '') else null end,
         ia_erro = case when p_participa then left(nullif(p_erro, ''), 500) else null end,
         ia_situacao = case
           when not p_participa then 'desligada'
           when nullif(p_erro, '') is not null then 'erro'
           when nullif(p_bot, '') is not null then 'agendada'
           else 'desligada' end
   where id = p_id and status = 'agendada' and excluido_em is null;
  if not found then
    raise exception 'Só reunião agendada aceita a IA.' using errcode = 'P0001';
  end if;
end;
$$;

-- Dados para o servidor montar o pedido à IA: reunião, participantes (id e nome) e cliente/lead.
create or replace function public.ia_contexto_reuniao(p_bot text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reuniao_id', r.id,
    'titulo', r.titulo,
    'pauta', r.pauta,
    'tipo', r.tipo,
    'inicio', r.inicio,
    'cliente', (select c.nome from public.clientes c where c.id = r.cliente_id),
    'lead', (select l.empresa from public.leads l where l.id = r.lead_id),
    'participantes', coalesce((
      select jsonb_agg(jsonb_build_object('membro_id', m.id, 'nome', p.nome))
      from public.reuniao_participantes rp
      join public.membros m on m.agencia_id = rp.agencia_id and m.id = rp.membro_id
      join public.pessoas p on p.id = m.pessoa_id
      where rp.reuniao_id = r.id and rp.excluido_em is null
    ), '[]'::jsonb)
  )
  from public.reunioes r
  where r.ia_bot_id = p_bot and r.excluido_em is null;
$$;

create or replace function public.ia_atualizar_situacao(p_bot text, p_situacao text, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_situacao not in ('agendada', 'gravando', 'processando', 'erro') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  update public.reunioes
     set ia_situacao = p_situacao, ia_erro = case when p_situacao = 'erro' then left(p_erro, 500) end
   where ia_bot_id = p_bot and excluido_em is null and ia_situacao <> 'pronta';
end;
$$;

-- Grava a ata feita pela IA. p_pendencias: [{descricao, responsavel (membro_id), prazo (AAAA-MM-DD)}].
-- Repetir a chamada não faz nada (o aviso do Recall pode chegar mais de uma vez).
create or replace function public.ia_gravar_ata(p_bot text, p_ata text, p_decisoes text, p_pendencias jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r      public.reunioes;
  v_item   jsonb;
  v_resp   uuid;
  v_pessoa uuid;
  v_n      integer := 0;
begin
  select * into v_r from public.reunioes
   where ia_bot_id = p_bot and excluido_em is null
   for update;
  if not found then
    raise exception 'Reunião da IA não encontrada.' using errcode = 'P0001';
  end if;
  if v_r.ia_situacao = 'pronta' then
    return;
  end if;
  update public.reunioes
     set ata = left(nullif(btrim(coalesce(p_ata, '')), ''), 20000),
         decisoes = left(nullif(btrim(coalesce(p_decisoes, '')), ''), 8000),
         ata_em = now(), ata_por = null, ia_situacao = 'pronta', ia_erro = null,
         status = case when status = 'agendada' then 'realizada' else status end
   where id = v_r.id;

  for v_item in select * from jsonb_array_elements(coalesce(p_pendencias, '[]'::jsonb)) loop
    exit when v_n >= 20;
    continue when char_length(btrim(coalesce(v_item ->> 'descricao', ''))) < 2;
    v_resp := null;
    begin
      v_resp := (v_item ->> 'responsavel')::uuid;
    exception when others then
      v_resp := null;
    end;
    select m.pessoa_id into v_pessoa from public.membros m
     where m.agencia_id = v_r.agencia_id and m.id = v_resp and m.ativo and m.excluido_em is null;
    continue when not found;
    insert into public.reuniao_pendencias (agencia_id, reuniao_id, descricao, responsavel_id, prazo, criado_por)
    values (v_r.agencia_id, v_r.id, left(btrim(v_item ->> 'descricao'), 500), v_resp,
            case when (v_item ->> 'prazo') ~ '^\d{4}-\d{2}-\d{2}$' then (v_item ->> 'prazo')::date end, null);
    v_n := v_n + 1;
    perform app.notificar(v_r.agencia_id, v_pessoa, 'reuniao', 'Pendência para você aprovar',
      left(btrim(v_item ->> 'descricao'), 300) || ' (reunião: ' || v_r.titulo || ')', null, null, null);
  end loop;

  -- quem participou (e quem agendou) é avisado de que a ata está pronta
  for v_pessoa in
    select distinct x from (
      select m.pessoa_id as x
        from public.reuniao_participantes rp
        join public.membros m on m.agencia_id = rp.agencia_id and m.id = rp.membro_id
       where rp.reuniao_id = v_r.id and rp.excluido_em is null
      union
      select v_r.criado_por
    ) t where x is not null
  loop
    perform app.notificar(v_r.agencia_id, v_pessoa, 'reuniao', 'Ata pronta: ' || v_r.titulo,
      'A IA gerou a ata e as decisões. Confira e ajuste se precisar.', null, null, null);
  end loop;
end;
$$;

revoke execute on function public.definir_ia_reuniao(uuid, boolean, text, text) from public, anon;
grant execute on function public.definir_ia_reuniao(uuid, boolean, text, text) to authenticated;
revoke execute on function public.ia_contexto_reuniao(text), public.ia_atualizar_situacao(text, text, text),
  public.ia_gravar_ata(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ia_contexto_reuniao(text), public.ia_atualizar_situacao(text, text, text),
  public.ia_gravar_ata(text, text, text, jsonb) to service_role;
