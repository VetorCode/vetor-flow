-- O cliente pede pelo portal: título, o que precisa, objetivo, prazo desejado e links de referência.
-- O pedido nasce em triagem (origem 'portal'), com o atendimento do cliente avisado, como qualquer
-- pedido aberto pela equipe. Só quem tem o acesso "pode solicitar" no cliente usa; a função é a
-- única porta (o cliente não escreve direto na tabela de pedidos).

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
    raise exception 'O prazo desejado já passou.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_links), 0) > 10 then
    raise exception 'Use no máximo 10 links.' using errcode = '22023';
  end if;
  if (select count(*) from public.pedidos
      where criado_por = auth.uid() and origem = 'portal' and criado_em > now() - interval '1 day') >= 10 then
    raise exception 'Você já enviou muitos pedidos hoje. Fale com a agência.' using errcode = 'P0001';
  end if;

  if p_prazo_desejado is not null then
    v_texto := v_texto || E'\n\nPrazo desejado pelo cliente: ' || to_char(p_prazo_desejado, 'DD/MM/YYYY');
  end if;

  insert into public.pedidos (agencia_id, cliente_id, titulo, briefing, objetivo, origem)
  values (v_agencia, p_cliente, v_titulo, v_texto, v_obj, 'portal')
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
