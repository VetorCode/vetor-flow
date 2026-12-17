-- A prorrogação automática por falta de aprovação do cliente passa a mexer só no prazo da própria tarefa de
-- aprovação. Empurrar as etapas seguintes, a data de publicação e o prazo oficial do pedido vira uma proposta
-- que o atendimento aprova ou recusa (post de data específica pode não poder mudar). O atendimento é sempre avisado.

create table public.prorrogacoes (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  cliente_id       uuid not null,
  pedido_id        uuid not null,
  peca_id          uuid not null,
  tarefa_id        uuid not null,
  -- dias corridos que as etapas seguintes, a publicação e o pedido andariam
  dias             integer not null check (dias > 0),
  nova_publicacao  date,
  estado           text not null default 'pendente' check (estado in ('pendente', 'aprovada', 'mantida')),
  decidido_por     uuid,
  decidido_em      timestamptz,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, pedido_id) references public.pedidos (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, tarefa_id) references public.tarefas (agencia_id, id)
);
create unique index prorrogacoes_uma_pendente on public.prorrogacoes (tarefa_id) where estado = 'pendente' and excluido_em is null;
create index prorrogacoes_pedido on public.prorrogacoes (pedido_id) where excluido_em is null;

create trigger prorrogacoes_atualizado_em before update on public.prorrogacoes
  for each row execute function app.tocar_atualizado_em();
create trigger prorrogacoes_atividade after insert or update on public.prorrogacoes
  for each row execute function app.registrar_atividade();

alter table public.prorrogacoes enable row level security;
revoke all on public.prorrogacoes from anon, authenticated;
grant select on public.prorrogacoes to authenticated;
create policy prorrogacoes_ver on public.prorrogacoes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
-- sem política de escrita nem de DELETE: tudo passa pelas funções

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
  v_pub    date;
  v_quem   uuid;
  v_n      integer := 0;
begin
  for t in
    select ta.id, ta.agencia_id, ta.cliente_id, ta.peca_id, ta.ordem, ta.prazo, ta.prorrogacoes, ta.limite_avisado_em,
           pc.pedido_id, pc.titulo as peca, pc.data_publicacao, pe.numero, pe.titulo as pedido, pe.triagem_responsavel_id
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

    -- só a tarefa de aprovação anda; o resto vira proposta para o atendimento decidir
    update public.tarefas set prazo = v_novo, prorrogacoes = prorrogacoes + 1 where id = t.id;
    v_pub := t.data_publicacao;
    update public.prorrogacoes
       set dias = dias + v_delta, nova_publicacao = nova_publicacao + v_delta
     where tarefa_id = t.id and estado = 'pendente' and excluido_em is null;
    if not found then
      insert into public.prorrogacoes (agencia_id, cliente_id, pedido_id, peca_id, tarefa_id, dias, nova_publicacao)
      values (t.agencia_id, t.cliente_id, t.pedido_id, t.peca_id, t.id, v_delta, v_pub + v_delta);
    end if;

    for v_quem in
      select a.pessoa_id from public.acessos_cliente a
       where a.cliente_id = t.cliente_id and a.pode_aprovar and a.excluido_em is null
    loop
      perform app.notificar(t.agencia_id, v_quem, 'prazo',
        'Prazo prorrogado: ' || t.peca,
        'Por falta de aprovação, o prazo da tarefa foi prorrogado em 1 dia útil.',
        t.pedido_id, t.peca_id, t.id);
    end loop;
    for v_quem in
      select x from (
        select t.triagem_responsavel_id as x
        union select m.pessoa_id from public.clientes cl join public.membros m on m.id = cl.responsavel_id where cl.id = t.cliente_id
      ) s where x is not null
    loop
      perform app.notificar(t.agencia_id, v_quem, 'prazo',
        'Decida a prorrogação: ' || t.peca,
        'O cliente não aprovou (prorrogação ' || (t.prorrogacoes + 1) || ' de ' || c_limite
          || '). As etapas seguintes e a data de publicação NÃO mudaram. Abra o pedido #' || t.numero
          || ' e decida se empurra as datas. Vale ligar para o cliente.',
        t.pedido_id, t.peca_id, t.id);
    end loop;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function app.prorrogar_aprovacoes_vencidas(timestamptz) from public, anon, authenticated;

-- O atendimento aprova (empurra etapas seguintes, publicação e prazo oficial do pedido) ou mantém as datas.
create or replace function public.decidir_prorrogacao(p_id uuid, p_aprovar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag  uuid := app.agencia_ativa();
  v_pr  public.prorrogacoes;
  v_t   public.tarefas;
  v_ped public.pedidos;
  v_pp  date;
  v_data date;
  v_quem uuid;
begin
  if auth.uid() is null or v_ag is null or not (app.posso('pedidos.triar') or app.posso('configuracoes.editar')) then
    raise exception 'Só o atendimento decide a prorrogação.' using errcode = '42501';
  end if;
  select * into v_pr from public.prorrogacoes
   where id = p_id and agencia_id = v_ag and estado = 'pendente' and excluido_em is null
     and cliente_id in (select app.clientes_da_equipe())
   for update;
  if not found then
    raise exception 'Prorrogação não encontrada ou já decidida.' using errcode = 'P0002';
  end if;
  select * into v_t from public.tarefas where id = v_pr.tarefa_id;
  if v_t.status <> 'em_andamento' then
    raise exception 'O cliente já resolveu a aprovação; não há mais o que prorrogar.' using errcode = 'P0001';
  end if;

  if p_aprovar then
    update public.tarefas set prazo = prazo + v_pr.dias
     where peca_id = v_pr.peca_id and id <> v_pr.tarefa_id and excluido_em is null and prazo is not null
       and status in ('pendente', 'em_andamento');
    update public.pecas set data_publicacao = data_publicacao + v_pr.dias
     where id = v_pr.peca_id and data_publicacao is not null;

    select * into v_ped from public.pedidos where id = v_pr.pedido_id;
    select max(data_publicacao) into v_pp from public.pecas
     where pedido_id = v_pr.pedido_id and excluido_em is null and status <> 'cancelada';
    v_data := coalesce(greatest(v_ped.prazo_prometido, v_pp), v_pp, v_ped.prazo_prometido);
    if v_data is not null and v_data is distinct from v_ped.prazo_prometido then
      update public.pedidos
         set prazo_prometido = v_data, prazo_situacao = 'alterado',
             prazo_justificativa = 'Por falta de aprovação do cliente, o prazo foi prorrogado.',
             prazo_definido_em = now(), prazo_definido_por = auth.uid()
       where id = v_pr.pedido_id;
      for v_quem in
        select a.pessoa_id from public.acessos_cliente a
         where a.cliente_id = v_pr.cliente_id and a.pode_aprovar and a.excluido_em is null
      loop
        perform app.notificar(v_pr.agencia_id, v_quem, 'prazo',
          'Novo prazo de entrega: #' || v_ped.numero || ' ' || v_ped.titulo,
          'Por falta de aprovação, a entrega foi prorrogada. Nova data: ' || to_char(v_data, 'DD/MM/YYYY') || '.',
          v_pr.pedido_id, v_pr.peca_id, v_pr.tarefa_id);
      end loop;
    end if;
  end if;

  update public.prorrogacoes
     set estado = case when p_aprovar then 'aprovada' else 'mantida' end,
         decidido_por = auth.uid(), decidido_em = now()
   where id = v_pr.id;
end;
$$;
revoke execute on function public.decidir_prorrogacao(uuid, boolean) from public, anon;
grant execute on function public.decidir_prorrogacao(uuid, boolean) to authenticated;
