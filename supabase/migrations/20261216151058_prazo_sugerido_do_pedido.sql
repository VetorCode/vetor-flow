-- O prazo que o cliente coloca no pedido é só uma sugestão. O prazo oficial (prazo_prometido) é do
-- atendimento: ele confirma o prazo sugerido ou defende outro, com justificativa, e o cliente é avisado.
--   prazo_situacao: 'aguardando' (cliente sugeriu, falta o atendimento), 'confirmado' (o oficial é o sugerido
--   ou o pedido não teve sugestão), 'alterado' (o atendimento defendeu outra data, com justificativa).

alter table public.pedidos
  add column prazo_sugerido date,
  add column prazo_situacao text check (prazo_situacao in ('aguardando', 'confirmado', 'alterado')),
  add column prazo_justificativa text check (prazo_justificativa is null or char_length(prazo_justificativa) <= 1000),
  add column prazo_definido_em timestamptz,
  add column prazo_definido_por uuid;

-- Pedidos que já tinham prazo oficial seguem como confirmados.
update public.pedidos set prazo_situacao = 'confirmado' where prazo_prometido is not null;

-- O prazo oficial só muda pela função abaixo (que registra quem e quando, e avisa o cliente).
revoke update (prazo_prometido) on public.pedidos from authenticated;

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao', 'contrato', 'passagem',
                  'prazo'));

-- O pedido do portal guarda o prazo como sugestão (antes ia só como texto no briefing).
create or replace function public.solicitar_pedido(
  p_cliente uuid,
  p_titulo text,
  p_briefing text,
  p_objetivo text,
  p_prazo_desejado date,
  p_links text[]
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
  if coalesce(cardinality(p_links), 0) > 10 then
    raise exception 'Use no máximo 10 links.' using errcode = '22023';
  end if;
  if (select count(*) from public.pedidos
      where criado_por = auth.uid() and origem = 'portal' and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'Você já enviou muitos pedidos hoje. Fale com a agência.' using errcode = 'P0001';
  end if;

  insert into public.pedidos (agencia_id, cliente_id, titulo, briefing, objetivo, origem, prazo_sugerido, prazo_situacao)
  values (v_agencia, p_cliente, v_titulo, v_texto, v_obj, 'portal', p_prazo_desejado,
          case when p_prazo_desejado is null then null else 'aguardando' end)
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
revoke execute on function public.solicitar_pedido(uuid, text, text, text, date, text[]) from public, anon;
grant execute on function public.solicitar_pedido(uuid, text, text, text, date, text[]) to authenticated;

-- O atendimento confirma o prazo sugerido ou defende outro (com justificativa).
create or replace function public.definir_prazo_pedido(
  p_pedido uuid,
  p_prazo date,
  p_justificativa text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped    public.pedidos;
  v_just   text := nullif(btrim(coalesce(p_justificativa, '')), '');
  v_igual  boolean;
  v_titulo text;
  v_texto  text;
begin
  if auth.uid() is null or not app.posso('pedidos.triar') then
    raise exception 'Só o atendimento define o prazo do pedido.' using errcode = '42501';
  end if;
  select * into v_ped from public.pedidos
   where id = p_pedido and agencia_id = app.agencia_ativa() and excluido_em is null;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0001';
  end if;
  if p_prazo is null then
    raise exception 'Informe o prazo.' using errcode = '22023';
  end if;
  if p_prazo < app.hoje() then
    raise exception 'O prazo já passou.' using errcode = '22023';
  end if;
  if v_just is not null and length(v_just) > 1000 then
    raise exception 'A justificativa ficou longa demais (máximo 1.000 letras).' using errcode = '22023';
  end if;
  v_igual := v_ped.prazo_sugerido is null or v_ped.prazo_sugerido = p_prazo;
  if not v_igual and (v_just is null or length(v_just) < 5) then
    raise exception 'Explique ao cliente por que o prazo é outro.' using errcode = '22023';
  end if;

  update public.pedidos
     set prazo_prometido = p_prazo,
         prazo_situacao = case when v_igual then 'confirmado' else 'alterado' end,
         prazo_justificativa = case when v_igual then null else v_just end,
         prazo_definido_em = now(),
         prazo_definido_por = auth.uid()
   where id = p_pedido;

  -- avisa quem pediu pelo portal
  if v_ped.origem = 'portal' and v_ped.criado_por is not null then
    v_titulo := case when v_igual then 'Prazo confirmado: ' else 'Novo prazo: ' end
                || '#' || v_ped.numero || ' ' || v_ped.titulo;
    v_texto := case when v_igual
                 then 'A agência confirmou o prazo de ' || to_char(p_prazo, 'DD/MM/YYYY') || '.'
                 else 'A agência definiu o prazo de ' || to_char(p_prazo, 'DD/MM/YYYY')
                      || ' (você sugeriu ' || to_char(v_ped.prazo_sugerido, 'DD/MM/YYYY') || '). ' || v_just
               end;
    perform app.notificar(v_ped.agencia_id, v_ped.criado_por, 'prazo', v_titulo, v_texto, v_ped.id, null, null);
  end if;
end;
$$;
revoke execute on function public.definir_prazo_pedido(uuid, date, text) from public, anon;
grant execute on function public.definir_prazo_pedido(uuid, date, text) to authenticated;
