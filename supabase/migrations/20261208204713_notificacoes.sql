-- Notificações dentro do sistema: quem precisa agir é avisado quando a etapa chega a ele,
-- quando é escalado, quando uma etapa volta para ele, quando um pedido espera triagem e
-- quando alguém comenta numa peça em que ele tem etapa.
--
-- Só os gatilhos criam avisos (a pessoa não escreve na tabela); cada um lê só os seus e
-- pode marcar como lido. Ninguém é avisado do que ele mesmo fez.

create table public.notificacoes (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  pessoa_id     uuid not null references public.pessoas (id) on delete cascade,
  tipo          text not null check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem')),
  titulo        text not null check (length(titulo) between 1 and 200),
  texto         text check (texto is null or length(texto) <= 500),
  pedido_id     uuid,
  peca_id       uuid,
  tarefa_id     uuid,
  lida_em       timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, pedido_id) references public.pedidos (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, tarefa_id) references public.tarefas (agencia_id, id)
);
create index notificacoes_pessoa on public.notificacoes (pessoa_id, criado_em desc) where excluido_em is null;
create index notificacoes_nao_lidas on public.notificacoes (pessoa_id) where excluido_em is null and lida_em is null;

create trigger notificacoes_atualizado_em before update on public.notificacoes
  for each row execute function app.tocar_atualizado_em();

alter table public.notificacoes enable row level security;
revoke all on public.notificacoes from anon, authenticated;
grant select on public.notificacoes to authenticated;
grant update (lida_em) on public.notificacoes to authenticated;

create policy notificacoes_ver on public.notificacoes for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()));
create policy notificacoes_marcar on public.notificacoes for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()))
  with check (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()));

-- Cria o aviso; ignora quem não existe e quem fez a ação.
create or replace function app.notificar(
  p_agencia uuid, p_pessoa uuid, p_tipo text, p_titulo text, p_texto text,
  p_pedido uuid, p_peca uuid, p_tarefa uuid
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_pessoa is null or p_pessoa is not distinct from auth.uid() then
    return;
  end if;
  insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, pedido_id, peca_id, tarefa_id, criado_por)
  values (p_agencia, p_pessoa, p_tipo, left(p_titulo, 200), left(p_texto, 500), p_pedido, p_peca, p_tarefa, auth.uid());
end;
$$;
revoke execute on function app.notificar(uuid, uuid, text, text, text, uuid, uuid, uuid) from public, anon, authenticated;

-- Quem faz a etapa quando ela não tem responsável: a equipe do cliente (e o responsável da conta) com o cargo da etapa.
create or replace function app.candidatos_da_etapa(p_cliente uuid, p_cargo uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct m.pessoa_id
  from (
    select ce.pessoa_id, ce.agencia_id
    from public.cliente_equipe ce
    where ce.cliente_id = p_cliente and ce.excluido_em is null
    union
    select m2.pessoa_id, cl.agencia_id
    from public.clientes cl
    join public.membros m2 on m2.agencia_id = cl.agencia_id and m2.id = cl.responsavel_id
    where cl.id = p_cliente
  ) x
  join public.membros m on m.agencia_id = x.agencia_id and m.pessoa_id = x.pessoa_id
  where p_cargo is not null and m.ativo and m.excluido_em is null and m.cargo_id = p_cargo;
$$;
revoke execute on function app.candidatos_da_etapa(uuid, uuid) from public, anon, authenticated;

create or replace function app.notificar_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca   public.pecas;
  v_titulo text;
  v_quem   uuid;
begin
  if new.status <> 'em_andamento' and not (tg_op = 'UPDATE' and new.status = 'pendente') then
    return new;
  end if;
  select * into v_peca from public.pecas where id = new.peca_id;
  if not found or v_peca.status = 'cancelada' then
    return new;
  end if;

  if new.status = 'em_andamento' and (tg_op = 'INSERT' or old.status is distinct from 'em_andamento') then
    if tg_op = 'UPDATE' and old.status = 'concluida' then
      v_titulo := 'Devolvida para você: ' || new.titulo || ' · ' || v_peca.titulo;
      for v_quem in
        select x from (select new.pessoa_id as x where new.pessoa_id is not null
                       union select app.candidatos_da_etapa(new.cliente_id, new.cargo_id) where new.pessoa_id is null) s
      loop
        perform app.notificar(new.agencia_id, v_quem, 'devolvida', v_titulo, new.motivo_devolucao, v_peca.pedido_id, new.peca_id, new.id);
      end loop;
    else
      v_titulo := 'Sua vez: ' || new.titulo || ' · ' || v_peca.titulo;
      for v_quem in
        select x from (select new.pessoa_id as x where new.pessoa_id is not null
                       union select app.candidatos_da_etapa(new.cliente_id, new.cargo_id) where new.pessoa_id is null) s
      loop
        perform app.notificar(new.agencia_id, v_quem, 'sua_vez', v_titulo,
                              case when new.prazo is not null then 'Prazo: ' || to_char(new.prazo, 'DD/MM/YYYY') end,
                              v_peca.pedido_id, new.peca_id, new.id);
      end loop;
    end if;
  elsif tg_op = 'UPDATE' and new.pessoa_id is not null and new.pessoa_id is distinct from old.pessoa_id then
    perform app.notificar(
      new.agencia_id, new.pessoa_id, 'atribuida',
      'Você foi escalado: ' || new.titulo || ' · ' || v_peca.titulo,
      case when new.status = 'em_andamento' then 'É a sua vez agora.' else 'Começa quando a etapa anterior terminar.' end,
      v_peca.pedido_id, new.peca_id, new.id
    );
  end if;
  return new;
end;
$$;
revoke execute on function app.notificar_etapa() from public, anon, authenticated;

create trigger tarefas_notificar after insert or update of status, pessoa_id on public.tarefas
  for each row execute function app.notificar_etapa();

create or replace function app.notificar_triagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado = 'triagem' and new.triagem_responsavel_id is not null then
    perform app.notificar(new.agencia_id, new.triagem_responsavel_id, 'triagem',
                          'Novo pedido para triar: #' || new.numero || ' ' || new.titulo,
                          case when new.prazo_triagem is not null then 'Prazo: ' || to_char(new.prazo_triagem, 'DD/MM/YYYY') end,
                          new.id, null, null);
  end if;
  return new;
end;
$$;
revoke execute on function app.notificar_triagem() from public, anon, authenticated;

create trigger pedidos_notificar after insert on public.pedidos
  for each row execute function app.notificar_triagem();

create or replace function app.notificar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text;
  v_pedido uuid;
  v_quem   uuid;
begin
  select p.titulo, p.pedido_id into v_titulo, v_pedido from public.pecas p where p.id = new.peca_id;
  for v_quem in
    select distinct t.pessoa_id from public.tarefas t
    where t.peca_id = new.peca_id and t.pessoa_id is not null and t.status <> 'cancelada' and t.excluido_em is null
  loop
    perform app.notificar(new.agencia_id, v_quem, 'comentario', 'Novo comentário em ' || v_titulo, left(new.texto, 140),
                          v_pedido, new.peca_id, new.tarefa_id);
  end loop;
  return new;
end;
$$;
revoke execute on function app.notificar_comentario() from public, anon, authenticated;

create trigger comentarios_notificar after insert on public.comentarios
  for each row execute function app.notificar_comentario();
