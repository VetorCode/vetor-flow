-- Aprovação do cliente que passa do prazo: depois das 18h do dia do vencimento o sistema prorroga 1 dia útil,
-- empurra junto as etapas seguintes, a data de publicação e o prazo oficial do pedido, e avisa o cliente
-- (no portal e por e-mail) e o atendimento. No máximo 3 vezes por tarefa; depois só avisa o atendimento
-- para ligar para o cliente.

alter table public.tarefas
  add column prorrogacoes integer not null default 0 check (prorrogacoes >= 0),
  add column limite_avisado_em timestamptz;

create or replace function app.prorrogar_aprovacoes_vencidas(p_agora timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_limite constant integer := 3;
  v_hoje   date := (p_agora at time zone 'America/Sao_Paulo')::date;
  v_depois_das_18 boolean := (p_agora at time zone 'America/Sao_Paulo')::time >= time '18:00';
  t        record;
  v_novo   date;
  v_delta  integer;
  v_pp     date;
  v_just   text;
  v_data   date;
  v_quem   uuid;
  v_n      integer := 0;
begin
  for t in
    select ta.id, ta.agencia_id, ta.cliente_id, ta.peca_id, ta.ordem, ta.prazo, ta.prorrogacoes, ta.limite_avisado_em,
           pc.pedido_id, pc.titulo as peca, pe.numero, pe.titulo as pedido, pe.triagem_responsavel_id,
           pe.prazo_prometido
    from public.tarefas ta
    join public.pecas pc on pc.id = ta.peca_id
    join public.pedidos pe on pe.id = pc.pedido_id
    where ta.tipo = 'aprovacao_cliente' and ta.status = 'em_andamento' and ta.excluido_em is null
      and ta.prazo is not null
      and pc.excluido_em is null and pc.status not in ('cancelada', 'publicada', 'concluida')
      and pe.excluido_em is null and pe.estado <> 'cancelado'
      and (ta.prazo < v_hoje or (ta.prazo = v_hoje and v_depois_das_18))
    order by ta.id
    for update of ta
  loop
    if t.prorrogacoes >= c_limite then
      if t.limite_avisado_em is null then
        update public.tarefas set limite_avisado_em = p_agora where id = t.id;
        for v_quem in
          select x from (
            select t.triagem_responsavel_id as x
            union select m.pessoa_id from public.clientes cl join public.membros m on m.id = cl.responsavel_id where cl.id = t.cliente_id
          ) s where x is not null
        loop
          perform app.notificar(t.agencia_id, v_quem, 'prazo',
            'Aprovação parada: ' || t.peca,
            'O cliente não aprovou e o prazo já foi prorrogado ' || c_limite || ' vezes. Ligue para o cliente: o sistema não prorroga mais sozinho.',
            t.pedido_id, t.peca_id, t.id);
        end loop;
      end if;
      continue;
    end if;

    v_novo := app.somar_dias_uteis(greatest(t.prazo, v_hoje), 1);
    v_delta := v_novo - t.prazo;

    update public.tarefas set prazo = prazo + v_delta
     where peca_id = t.peca_id and excluido_em is null and prazo is not null
       and status in ('pendente', 'em_andamento');
    update public.tarefas set prorrogacoes = prorrogacoes + 1 where id = t.id;
    update public.pecas set data_publicacao = data_publicacao + v_delta
     where id = t.peca_id and data_publicacao is not null;

    -- o prazo oficial do pedido acompanha a peça que mais demora
    select max(data_publicacao) into v_pp from public.pecas
     where pedido_id = t.pedido_id and excluido_em is null and status <> 'cancelada';
    v_data := coalesce(greatest(t.prazo_prometido, v_pp), v_pp, t.prazo_prometido);
    if v_data is not null and v_data is distinct from t.prazo_prometido then
      v_just := 'Por falta de aprovação do cliente, o prazo foi prorrogado em 1 dia útil.';
      update public.pedidos
         set prazo_prometido = v_data, prazo_situacao = 'alterado', prazo_justificativa = v_just,
             prazo_definido_em = p_agora, prazo_definido_por = null
       where id = t.pedido_id;
    end if;

    for v_quem in
      select a.pessoa_id from public.acessos_cliente a
       where a.cliente_id = t.cliente_id and a.pode_aprovar and a.excluido_em is null
    loop
      perform app.notificar(t.agencia_id, v_quem, 'prazo',
        'Prazo prorrogado: ' || t.peca,
        'Por falta de aprovação, o prazo da tarefa foi prorrogado em 1 dia útil.'
          || case when v_data is not null then ' Nova data de entrega: ' || to_char(v_data, 'DD/MM/YYYY') || '.' else '' end,
        t.pedido_id, t.peca_id, t.id);
    end loop;
    for v_quem in
      select x from (
        select t.triagem_responsavel_id as x
        union select m.pessoa_id from public.clientes cl join public.membros m on m.id = cl.responsavel_id where cl.id = t.cliente_id
      ) s where x is not null
    loop
      perform app.notificar(t.agencia_id, v_quem, 'prazo',
        'Prazo prorrogado (sem aprovação do cliente): ' || t.peca,
        'Prorrogação ' || (t.prorrogacoes + 1) || ' de ' || c_limite || '. Vale ligar para o cliente.',
        t.pedido_id, t.peca_id, t.id);
    end loop;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function app.prorrogar_aprovacoes_vencidas(timestamptz) from public, anon, authenticated;

-- Roda todo dia às 18h05 (horário de Brasília = 21:05 UTC), onde o pg_cron existir.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('prorrogar-aprovacoes-do-cliente', '5 21 * * *', 'select app.prorrogar_aprovacoes_vencidas()');
  end if;
end
$$;
