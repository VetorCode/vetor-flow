-- O cliente corrige o pedido que fez pelo portal enquanto ele ainda está em triagem. Só o autor edita,
-- e só título, briefing, objetivo e prazo sugerido. O prazo só muda se o atendimento ainda não respondeu
-- (depois de confirmado ou alterado, o prazo oficial é da agência). Quem faz a triagem é avisado.
create or replace function public.editar_pedido_portal(
  p_pedido uuid,
  p_titulo text,
  p_briefing text,
  p_objetivo text,
  p_prazo_sugerido date
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped    public.pedidos;
  v_titulo text := btrim(coalesce(p_titulo, ''));
  v_texto  text := btrim(coalesce(p_briefing, ''));
  v_obj    text := nullif(btrim(coalesce(p_objetivo, '')), '');
  v_muda_prazo boolean;
begin
  if auth.uid() is null or app.agencia_ativa() is null or app.sou_equipe() then
    raise exception 'Só o cliente edita o próprio pedido pelo portal.' using errcode = '42501';
  end if;
  select * into v_ped from public.pedidos
   where id = p_pedido and agencia_id = app.agencia_ativa() and excluido_em is null
     and origem = 'portal' and criado_por = auth.uid();
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0001';
  end if;
  if v_ped.estado <> 'triagem' then
    raise exception 'Este pedido já está em andamento. Fale com o atendimento para mudar algo.'
      using errcode = 'P0001';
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

  v_muda_prazo := v_ped.prazo_situacao is null or v_ped.prazo_situacao = 'aguardando';
  if v_muda_prazo and p_prazo_sugerido is not null
     and p_prazo_sugerido is distinct from v_ped.prazo_sugerido and p_prazo_sugerido < app.hoje() then
    raise exception 'O prazo sugerido já passou.' using errcode = '22023';
  end if;

  update public.pedidos
     set titulo = v_titulo,
         briefing = v_texto,
         objetivo = v_obj,
         prazo_sugerido = case when v_muda_prazo then p_prazo_sugerido else prazo_sugerido end,
         prazo_situacao = case when v_muda_prazo
                               then case when p_prazo_sugerido is null then null else 'aguardando' end
                               else prazo_situacao end
   where id = p_pedido;

  if v_ped.triagem_responsavel_id is not null then
    perform app.notificar(v_ped.agencia_id, v_ped.triagem_responsavel_id, 'triagem',
                          'Pedido editado pelo cliente: #' || v_ped.numero || ' ' || v_titulo,
                          'O cliente mudou o pedido antes da triagem. Releia o briefing.',
                          v_ped.id, null, null);
  end if;
end;
$$;
revoke execute on function public.editar_pedido_portal(uuid, text, text, text, date) from public, anon;
grant execute on function public.editar_pedido_portal(uuid, text, text, text, date) to authenticated;
