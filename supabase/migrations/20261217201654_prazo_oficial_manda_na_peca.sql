-- O prazo oficial do pedido é o que o atendimento definiu, não a data que o cliente pediu. Quando o pedido tem
-- uma única peça, a data de publicação dela e os prazos das tarefas abertas passam a seguir o prazo oficial
-- (as tarefas andam junto, mantendo o espaçamento; se o prazo encurtou, nenhuma passa da nova data).
-- Também alinha os pedidos que já estavam com o prazo oficial diferente da data da peça.

create or replace function app.alinhar_peca_ao_prazo(p_pedido uuid, p_prazo date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca  public.pecas;
  v_delta integer;
begin
  if p_prazo is null or (select count(*) from public.pecas where pedido_id = p_pedido and excluido_em is null) <> 1 then
    return;
  end if;
  select * into v_peca from public.pecas where pedido_id = p_pedido and excluido_em is null;
  if v_peca.status in ('publicada', 'concluida', 'cancelada')
     or v_peca.data_publicacao is null or v_peca.data_publicacao = p_prazo then
    return;
  end if;
  v_delta := p_prazo - v_peca.data_publicacao;
  update public.pecas set data_publicacao = p_prazo where id = v_peca.id;
  update public.tarefas t
     set prazo = case
       when t.pos_publicacao then t.prazo + v_delta
       when v_delta > 0 then t.prazo + v_delta
       else least(t.prazo, p_prazo)
     end
   where t.peca_id = v_peca.id and t.excluido_em is null and t.prazo is not null
     and t.status in ('pendente', 'em_andamento');
end;
$$;
revoke execute on function app.alinhar_peca_ao_prazo(uuid, date) from public, anon, authenticated;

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

  -- o prazo oficial manda: a peça única do pedido e as tarefas dela passam a seguir essa data
  perform app.alinhar_peca_ao_prazo(p_pedido, p_prazo);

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

select app.alinhar_peca_ao_prazo(pd.id, pd.prazo_prometido)
  from public.pedidos pd
 where pd.excluido_em is null and pd.prazo_prometido is not null and pd.prazo_prometido >= app.hoje();
