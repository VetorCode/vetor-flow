-- Menções nos comentários da tarefa: "@Nome" marca alguém da equipe do cliente, e a pessoa recebe um aviso.
-- O texto guarda o "@Nome" como escrito; a lista de pessoas marcadas fica em comentarios.mencoes.
-- Só vale marcar quem é da equipe e enxerga o cliente (equipe do cliente, responsável ou quem vê todos).

create or replace function app.pessoa_ve_cliente(p_pessoa uuid, p_cliente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clientes cl
    join public.membros m on m.agencia_id = cl.agencia_id and m.pessoa_id = p_pessoa
                         and m.ativo and m.excluido_em is null
    join public.cargos c on c.id = m.cargo_id and c.tipo = 'equipe'
    where cl.id = p_cliente
      and (
        exists (
          select 1 from public.cargos cg
          where cg.tipo = 'equipe' and 'clientes.ver_todos' = any (cg.permissoes)
            and (cg.id = m.cargo_id
                 or cg.id in (select mc.cargo_id from public.membros_cargos mc
                              where mc.membro_id = m.id and mc.excluido_em is null))
        )
        or exists (select 1 from public.cliente_equipe ce
                   where ce.cliente_id = cl.id and ce.pessoa_id = p_pessoa and ce.excluido_em is null)
        or cl.responsavel_id = m.id
      )
  );
$$;
revoke execute on function app.pessoa_ve_cliente(uuid, uuid) from public, anon, authenticated;

alter table public.comentarios
  add column mencoes uuid[] not null default '{}' check (cardinality(mencoes) <= 20);
grant insert (mencoes) on public.comentarios to authenticated;

-- Só ficam as pessoas que realmente enxergam o cliente (e nunca o próprio autor).
create or replace function app.preparar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
begin
  select * into v_peca from public.pecas where id = new.peca_id and agencia_id = new.agencia_id and excluido_em is null;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if new.tarefa_id is not null and not exists (
    select 1 from public.tarefas t where t.id = new.tarefa_id and t.peca_id = new.peca_id
  ) then
    raise exception 'A etapa não é desta peça.' using errcode = 'P0001';
  end if;
  if new.versao_id is not null and not exists (
    select 1 from public.versoes v where v.id = new.versao_id and v.peca_id = new.peca_id
  ) then
    raise exception 'A versão não é desta peça.' using errcode = 'P0001';
  end if;
  new.texto := btrim(new.texto);
  new.cliente_id := v_peca.cliente_id;
  new.mencoes := coalesce(
    (select array_agg(distinct x) from unnest(new.mencoes) x
      where x is distinct from auth.uid() and app.pessoa_ve_cliente(x, v_peca.cliente_id)),
    '{}');
  return new;
end;
$$;
revoke execute on function app.preparar_comentario() from public, anon, authenticated;

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao', 'contrato', 'passagem',
                  'prazo', 'mencao'));

-- Quem foi marcado recebe "mencao"; quem faz alguma etapa da peça segue recebendo "comentario"
-- (sem aviso duplicado para quem foi marcado).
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
  foreach v_quem in array new.mencoes loop
    perform app.notificar(new.agencia_id, v_quem, 'mencao', 'Você foi mencionado em ' || v_titulo, left(new.texto, 140),
                          v_pedido, new.peca_id, new.tarefa_id);
  end loop;
  for v_quem in
    select distinct t.pessoa_id from public.tarefas t
    where t.peca_id = new.peca_id and t.pessoa_id is not null and t.status <> 'cancelada' and t.excluido_em is null
      and t.pessoa_id <> all (new.mencoes)
  loop
    perform app.notificar(new.agencia_id, v_quem, 'comentario', 'Novo comentário em ' || v_titulo, left(new.texto, 140),
                          v_pedido, new.peca_id, new.tarefa_id);
  end loop;
  return new;
end;
$$;
revoke execute on function app.notificar_comentario() from public, anon, authenticated;
